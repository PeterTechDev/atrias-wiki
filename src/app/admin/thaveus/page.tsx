import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { isWikiAdmin } from '@/lib/wikiAdmin'
import { AdminShell } from '../_components/AdminShell'
import { Ledger, type Row } from './ledger'
import { pendingCost, summarize, type Hour } from '@/lib/thaveusBilling'

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const date = (n: number) =>
  new Date(n).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  })

export const dynamic = 'force-dynamic'
async function guard() {
  if (!isWikiAdmin(new Request('http://localhost', { headers: await headers() }))) notFound()
}

const current = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' })
    .format(new Date())
    .slice(0, 7)
async function reconcile(data: FormData) {
  'use server'
  await guard()
  const month = current()
  const read = (key: string) => Number(String(data.get(key)).replace(',', '.'))
  const allowance = read('allowance'),
    balance = read('balance'),
    rate = read('rate')
  if (
    data.get('month') !== month ||
    !data.get('balance') ||
    ![allowance, balance, rate].every((n) => Number.isFinite(n) && Math.abs(n) < 100000) ||
    allowance < 0.01 ||
    rate < 0.000001
  )
    throw Error('Confira os valores e o mês.')
  await db.execute(sql`insert into thaveus_private.budget(month,allowance,balance,rate)
  values (${month + '-01'}::date,${allowance},${balance},${rate})
  on conflict(month) do update set allowance=excluded.allowance,balance=excluded.balance,rate=excluded.rate,checked_at=now()`)
  revalidatePath('/admin/thaveus')
}

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await guard()
  const now = current()
  const value = (await searchParams).month
  const month =
    typeof value === 'string' && /^20\d\d-(0[1-9]|1[012])$/.test(value) && value <= now ? value : now
  const start = month + '-01'
  const from = Date.parse(start + 'T00:00:00-03:00')
  const next = new Date(from)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const end = next.getTime()
  const rows =
    await db.execute(sql`select i.id,i.owner_id as owner,coalesce(nullif(p.display_name,''),'Jogador '||left(i.owner_id::text,6)) as name,
    to_char(i.created_at at time zone 'America/Sao_Paulo','DD/MM HH24:MI:SS') as stamp,
    i.kind,i.success,i.calls,i.usd::float8,i.incomplete,
    true as since
    from thaveus_private.interactions i left join wiki_profiles p on p.id=i.owner_id
    where i.created_at >= (${start}::timestamp at time zone 'America/Sao_Paulo')
    and i.created_at < ((${start}::timestamp+interval '1 month') at time zone 'America/Sao_Paulo')
    order by i.created_at desc`)
  const budget = (
    await db.execute(sql`select allowance::float8,balance::float8,rate::float8,extract(epoch from checked_at)*1000 as at_ms,
   to_char(checked_at at time zone 'America/Sao_Paulo','DD/MM HH24:MI') as stamp
   from thaveus_private.budget where month<=${start}::date order by month desc limit 1`)
  ).rows[0]
  const allowance = Number(budget?.allowance ?? process.env.THAVEUS_MONTHLY_BRL ?? 61.02)
  const rate = Number(budget?.rate ?? process.env.THAVEUS_BRL_PER_USD ?? 6.102)
  const balance = Number(budget?.balance ?? allowance)
  const sync = (
    await db.execute(
      sql`select state,hours,initial_credit,extract(epoch from attempted_at)*1000 as attempted,extract(epoch from synced_at)*1000 as synced from thaveus_private.cloud_sync where singleton`,
    )
  ).rows[0]
  const hours = (sync?.hours ?? []) as Hour[]
  const at = Number(budget?.at_ms ?? from)
  const cloud = summarize(
    hours,
    { at, balance, allowance, rate },
    sync?.initial_credit as string | null,
    from,
    end,
  )
  const pending = (
    await db.execute(
      sql`select extract(epoch from created_at)*1000 as ms,usd::float8 from thaveus_private.interactions where created_at>=to_timestamp(${at / 1000}) and created_at<to_timestamp(${end / 1000})`,
    )
  ).rows
  const outstanding = pendingCost(
    hours,
    pending.map(({ ms, usd }) => ({ ms, usd })),
    at,
    end,
    cloud.lastRate,
  )
  const waiting = sync?.state === 'waiting'
  const failed = sync?.state === 'error' || Date.now() - Number(sync?.attempted) > 8 * 3600000
  return (
    <AdminShell title="Consumo do Thaveus" subtitle="Vertex AI · Horário de Brasília">
      <form className="flex flex-wrap items-end gap-2 mb-5">
        <label className="text-sm font-bold">
          Mês de uso
          <input
            className="ml-2 rounded bg-white p-2"
            name="month"
            type="month"
            defaultValue={month}
            max={now}
            required
          />
        </label>
        <button className="bg-slate-900 text-amber-100 px-4 py-2 rounded">Consultar</button>
      </form>
      <Ledger
        key={month}
        rows={rows.rows as unknown as Row[]}
        rate={cloud.lastRate}
        allowance={Math.round((allowance / rate) * cloud.lastRate * 100) / 100}
        balance={cloud.balance - outstanding}
        stamp={String(budget?.stamp ?? '')}
        billing={
          <section className="rounded-lg border border-amber-900/20 bg-white/45 p-4 space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="font-cinzel text-lg">Google Cloud</h2>
              <strong className={failed ? 'text-red-800' : waiting ? 'text-amber-900' : 'text-emerald-800'}>
                {failed
                  ? 'Sincronização pendente'
                  : waiting
                    ? 'Aguardando a primeira exportação'
                    : 'BigQuery conectado'}
              </strong>
            </div>
            {sync?.synced ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(
                    [
                      ['Uso bruto', cloud.cost],
                      ['Créditos do benefício usados', cloud.applied],
                      ['Custo líquido', cloud.cost - cloud.credits],
                      ['Novos créditos estimados', cloud.grants],
                    ] as const
                  ).map(([label, n]) => (
                    <div key={label}>
                      {label}
                      <strong className="block text-lg">{brl(n)}</strong>
                    </div>
                  ))}
                </div>
                <p>
                  Última importação em {date(Number(sync.synced))}.{' '}
                  {cloud.latest
                    ? 'Último período faturado até ' + date(cloud.latest) + '.'
                    : 'Sem lançamentos neste período.'}
                </p>
              </>
            ) : (
              <p>
                O saldo continua usando a conferência manual e o consumo da wiki até o Google enviar dados.
              </p>
            )}
            <p>
              Consulta a cada 6 horas. A conta inteira entra no extrato. Há {brl(outstanding)} em uso local
              ainda sem cobertura identificada.
            </p>
            <p className="text-xs">
              O Google informa créditos usados. Estimamos a renovação quando um novo identificador mensal
              aparece no uso, com o câmbio do extrato. Créditos sem uso e expirações exigem conferência.
            </p>
          </section>
        }
      />
      <details className="mt-5 border-t border-amber-900/20 py-4">
        <summary className="cursor-pointer font-bold">Como conferir o saldo e as tarifas</summary>
        <p className="my-3 text-sm">
          O mês começa no dia 1. O benefício pode renovar em outra data. Confira o{' '}
          <a
            className="underline"
            href="https://console.cloud.google.com/billing"
            target="_blank"
            rel="noreferrer"
          >
            saldo em Billing → Credits
          </a>{' '}
          e as{' '}
          <a className="underline" href="https://cloud.google.com/model-garden/pricing">
            tarifas do Vertex
          </a>
          . A conversão do mês usa R$ {rate.toLocaleString('pt-BR', { maximumFractionDigits: 6 })} por dólar
          como referência inicial. O extrato pode chegar com atraso. Confira o saldo quando houver
          divergência.
        </p>
        {month === now && (
          <form action={reconcile} className="grid sm:grid-cols-3 gap-3">
            <input type="hidden" name="month" value={month} />
            {(
              [
                ['allowance', 'Crédito mensal (R$)', allowance],
                ['balance', 'Saldo atual no Google (R$)', undefined],
                ['rate', 'Reais por dólar', rate],
              ] as const
            ).map(([key, label, v]) => (
              <label key={key} className="text-sm">
                {label}
                <input
                  name={key}
                  type="number"
                  min={key === 'rate' ? 0.000001 : key === 'balance' ? 0 : 0.01}
                  max={99999}
                  step={key === 'rate' ? 0.000001 : 0.01}
                  required
                  defaultValue={v}
                  className="block w-full rounded bg-white p-2 mt-1"
                />
              </label>
            ))}
            <p className="sm:col-span-3 text-sm">
              Ao salvar, a estimativa parte do saldo informado agora e desconta apenas novos pedidos. A taxa
              recalcula os custos exibidos para todo o mês.
            </p>
            <button className="bg-slate-900 text-amber-100 rounded px-3 py-2">Salvar conferência</button>
          </form>
        )}
      </details>
    </AdminShell>
  )
}
