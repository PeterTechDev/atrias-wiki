'use client'
import { useState } from 'react'
import type { Entry } from '@/lib/thaveusMeter'
export type Row = Entry & { id: string; stamp: string; name: string; since: boolean }
const labels = { talk: 'Conversa', revise: 'Rascunho ou revisão', audio: 'Transcrição' }
const money = (v: number, detail = false) =>
  v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: detail ? 6 : 2,
  })
const pageSize = 15

export function Ledger({
  rows,
  rate,
  allowance,
  balance,
  stamp,
}: {
  rows: Row[]
  rate: number
  allowance: number
  balance: number
  stamp: string
}) {
  const [owner, select] = useState('')
  const [page, setPage] = useState(0)
  const people = new Map<
    string,
    { name: string; count: number; audio: number; usd: number; missing: number; errors: number }
  >()
  let total = 0,
    spent = 0,
    unknown = 0,
    interactions = 0,
    calls = 0
  for (const row of rows) {
    const person = people.get(row.owner) ?? {
      name: row.name,
      count: 0,
      audio: 0,
      usd: 0,
      missing: 0,
      errors: 0,
    }
    if (row.kind === 'audio') person.audio++
    else {
      person.count++
      interactions++
    }
    if (!row.success) person.errors++
    if (row.incomplete) {
      person.missing++
      unknown++
    }
    person.usd += row.usd
    people.set(row.owner, person)
    total += row.usd * rate
    if (row.since) spent += row.usd * rate
    calls += row.calls.length
  }
  const left = balance - spent
  const filtered = owner ? rows.filter((r) => r.owner === owner) : rows
  const pick = (id: string) => {
    select(id)
    setPage(0)
  }
  return (
    <div className="space-y-5 text-sm tabular-nums">
      <section className="bg-[#10253b] text-white rounded-lg p-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            [stamp ? 'Saldo estimado' : 'Orçamento restante', money(left)],
            ['Custo estimado', money(total)],
            ['Interações', interactions],
            ['Chamadas ao Vertex', calls],
          ].map(([label, value], i) => (
            <div key={label}>
              <div className="text-slate-300">{label}</div>
              <strong
                className={
                  'block text-xl sm:text-2xl mt-1 ' +
                  (i === 0 ? (left <= allowance * 0.1 ? 'text-orange-300' : 'text-amber-300') : '')
                }
              >
                {value}
              </strong>
            </div>
          ))}
        </div>
        <div className="mt-5 mb-2 h-2 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-amber-400"
            style={{ width: Math.max(0, Math.min(100, (left / allowance) * 100)) + '%' }}
          />
        </div>
        <p>
          {left < 0 ? 'Déficit de ' : 'Disponível · '}
          {((Math.abs(left) / allowance) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% de{' '}
          {money(allowance)} de referência mensal
        </p>
        <p className="mt-2 text-slate-300">
          {stamp
            ? 'Saldo conferido em ' + stamp + ' · ' + money(balance) + '.'
            : 'Sem conferência no Google. O orçamento considera apenas o uso registrado desde a instalação.'}
        </p>
      </section>
      {unknown > 0 && (
        <p role="status" className="rounded bg-orange-100 px-3 py-2 text-orange-950">
          {unknown} pedido(s) com custo incompleto. O saldo pode estar superestimado.
        </p>
      )}
      <p>
        Cada conversa ou revisão enviada conta uma vez, inclusive tentativas com falha. Transcrições entram
        no custo à parte. A narração da ElevenLabs fica fora deste painel.
      </p>
      <section>
        <h2 className="font-cinzel text-xl mb-3">Por jogador</h2>
        {!rows.length ? (
          <p className="bg-white/50 rounded p-5">
            Sem pedidos registrados neste mês. As próximas conversas com o Vertex aparecerão aqui.
          </p>
        ) : (
          <div className="grid gap-2">
            {[...people.entries()]
              .sort((a, b) => b[1].usd - a[1].usd)
              .map(([id, u]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={owner === id}
                  onClick={() => pick(owner === id ? '' : id)}
                  className={
                    'text-left p-3 rounded border flex flex-wrap justify-between gap-2 items-center ' +
                    (owner === id
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'border-amber-900/20 bg-white/50 hover:bg-white/80')
                  }
                >
                  <span className="min-w-0 break-words">
                    <strong>{u.name}</strong>
                    <span className="block text-xs mt-1">
                      {u.count} {u.count === 1 ? 'interação' : 'interações'} · {u.audio}{' '}
                      {u.audio === 1 ? 'transcrição' : 'transcrições'} · {u.errors}{' '}
                      {u.errors === 1 ? 'falha' : 'falhas'}
                    </span>
                  </span>
                  <strong>
                    {money(u.usd * rate, true)}
                    {u.missing ? ' (parcial)' : ''}
                  </strong>
                </button>
              ))}
          </div>
        )}
      </section>
      {!!rows.length && (
        <section>
          <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
            <h2 className="font-cinzel text-xl">Histórico · {filtered.length}</h2>
            {owner ? (
              <button className="underline p-2" onClick={() => pick('')}>
                Todos os jogadores
              </button>
            ) : (
              <span>Selecione um jogador para filtrar</span>
            )}
          </div>
          {filtered.slice(page * pageSize, (page + 1) * pageSize).map((r) => (
            <details key={r.id} className="border-b border-amber-950/20 py-2">
              <summary className="cursor-pointer py-1">
                <span className="inline-flex w-[90%] flex-wrap items-center justify-between gap-1 align-middle">
                  <span className="min-w-0 break-words">
                    <strong>{r.name}</strong> · {labels[r.kind]}
                    {!r.success && <b className="text-red-800"> · Falha</b>}
                    <span className="block text-xs text-slate-600">
                      {r.stamp} · {r.calls.length} {r.calls.length === 1 ? 'chamada' : 'chamadas'}
                    </span>
                  </span>
                  <strong>
                    {r.incomplete && !r.usd
                      ? 'Sem preço'
                      : money(r.usd * rate, true) + (r.incomplete ? ' (parcial)' : '')}
                  </strong>
                </span>
              </summary>
              {r.calls.map((c, i) => (
                <p className="bg-white/40 p-2 my-1 break-words" key={i}>
                  {c.model} · {c.input} tokens de entrada · {c.output} de saída e raciocínio ·{' '}
                  {c.usd === null ? 'Sem preço' : money(c.usd * rate, true)}
                </p>
              ))}
            </details>
          ))}
          {filtered.length > pageSize && (
            <div className="flex items-center justify-between mt-2">
              <button
                disabled={!page}
                className="p-3 disabled:opacity-40"
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              {page + 1} / {Math.ceil(filtered.length / pageSize)}
              <button
                disabled={(page + 1) * pageSize >= filtered.length}
                className="p-3 disabled:opacity-40"
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
