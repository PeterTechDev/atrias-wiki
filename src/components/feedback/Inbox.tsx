'use client'
import { useState, useEffect, useCallback } from 'react'
import { json, request } from './client'
import { Media } from './Evidence'
import { useAuth } from '../AuthProvider'
import './feedback.css'
const statuses: Record<string, string> = {
  new: 'Novo',
  review: 'Em análise',
  planned: 'Planejado',
  in_progress: 'Em andamento',
  resolved: 'Resolvido',
  duplicate: 'Duplicado',
  archived: 'Arquivado',
}
const publicLabels: Record<string, string> = {
  ...statuses,
  new: 'Recebido',
  duplicate: 'Já reportado',
  archived: 'Encerrado',
}
const priorities: Record<string, string> = {
  low: 'Baixa',
  normal: 'Normal',
  high: 'Alta',
  critical: 'Crítica',
}
const categories = [
  'Falha funcional',
  'Visual',
  'Desempenho',
  'Usabilidade',
  'Sugestão',
  'Correção de conteúdo',
  'Inconsistência narrativa',
  'Elogio',
]
const actions: Record<string, string> = {
  read: 'Consulta',
  note: 'Nota interna',
  commit: 'Commit',
  classification: 'Classificação',
  status: 'Status',
  reply: 'Resposta da equipe',
  draft: 'Rascunho',
  approval: 'Autorização para o Codex',
}
type Entry = {
  id: string
  protocol: string
  page_title: string
  page_path: string
  author?: string
  summary: string
  created_at: string
  kind: string
  status: string
  priority: string
  category: string
  unread: boolean
  media: string[]
  browser: string
}
type Detail = Entry & {
  message: string
  passage: string
  transcription: string
  diagnostic: unknown
  anchor: { section?: string }
  events: {
    id: string
    body: string
    kind: string
    actor: string
    created_at: string
  }[]
  files: { slot: string }[]
}
const date = (d: string) => new Date(d).toLocaleString('pt-BR')
function Filter({
  options,
  name,
  label,
  value,
}: {
  options: Record<string, string>
  name: string
  label: string
  value?: string
}) {
  return (
    <select aria-label={label} name={name} defaultValue={value || ''}>
      <option value="">{label}</option>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  )
}
function Attachment({ path, admin }: { path: string; admin: boolean }) {
  const [blob, set] = useState<Blob>(),
    [error, warn] = useState('')
  return blob ? (
    <Media blob={blob} />
  ) : (
    <button
      onClick={() =>
        request(path, {}, admin)
          .then((r) => r.blob())
          .then(set)
          .catch((e) => warn(e.message))
      }
    >
      {error ||
        'Abrir ' +
          (path.endsWith('capture')
            ? 'captura'
            : path.endsWith('audio')
              ? 'áudio'
              : 'imagem ' + path.slice(-1))}
    </button>
  )
}
export default function Inbox({ admin = false }: { admin?: boolean }) {
  const { user, loading } = useAuth()
  return loading ? (
    <p>Carregando…</p>
  ) : !admin && !user ? (
    <a href="/login?next=/me/feedback">Entre para ver seus feedbacks</a>
  ) : (
    <List key={user?.id || 'admin'} admin={admin} />
  )
}
function List({ admin }: { admin: boolean }) {
  const [rows, set] = useState<Entry[]>(),
    [filters, filter] = useState<Record<string, string>>({})
  const [item, view] = useState<Detail>(),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const labels = admin ? statuses : publicLabels
  const load = useCallback(async () => {
    try {
      set(await (await request('', {}, admin)).json())
    } catch (e) {
      warn((e as Error).message)
    }
  }, [admin])
  useEffect(() => {
    void load()
  }, [load])
  async function open(id: string, change?: object) {
    wait(true)
    warn('')
    try {
      const path = '?id=' + id
      if (change || !admin)
        await request(path, json(change || { action: 'read' }), admin)
      view({ ...(await (await request(path, {}, admin)).json()), id })
      await load()
      return true
    } catch (e) {
      warn((e as Error).message)
      return false
    } finally {
      wait(false)
    }
  }
  const matches = rows?.filter((r) =>
    Object.entries(filters).every(([k, v]) => {
      if (!v) return true
      if (k === 'search')
        return [
          r.summary,
          r.protocol,
          r.author,
          r.page_title,
          r.page_path,
          r.browser,
        ]
          .join(' ')
          .toLowerCase()
          .includes(v.toLowerCase())
      if (k === 'device')
        return (
          !!r.browser &&
          (/Android|iPhone|Mobile|iPad/i.test(r.browser)
            ? 'mobile'
            : 'desktop') === v
        )
      if (k === 'browser')
        return (
          !!r.browser &&
          (/Edg/i.test(r.browser)
            ? 'Edge'
            : /Firefox|FxiOS/i.test(r.browser)
              ? 'Firefox'
              : /Chrome|CriOS/i.test(r.browser)
                ? 'Chrome'
                : /Safari/i.test(r.browser)
                  ? 'Safari'
                  : 'Outro') === v
        )
      if (k === 'media') return r.media.some((m) => m.startsWith(v))
      if (k === 'owner') return v === (r.author ? 'member' : 'visitor')
      if (k === 'days')
        return Date.parse(r.created_at) > Date.now() - Number(v) * 86400000
      if (k === 'status' && v === 'active')
        return !['resolved', 'duplicate', 'archived'].includes(r.status)
      return r[k as keyof Entry] === v
    }),
  )
  return (
    <div className="atr-inbox" aria-busy={busy}>
      {error && <p role="alert">{error}</p>}
      {!item ? (
        <section>
          <header>
            <h2>
              {rows
                ? rows.length +
                  ' registros · ' +
                  rows.filter((r) => r.status === 'new').length +
                  ' novos'
                : 'Carregando…'}
            </h2>
            <button onClick={load}>Atualizar</button>
          </header>
          <form
            onSubmit={(e) => e.preventDefault()}
            onChange={(e) =>
              filter(
                Object.fromEntries(new FormData(e.currentTarget)) as Record<
                  string,
                  string
                >,
              )
            }
          >
            <input
              name="search"
              placeholder="Buscar por protocolo, texto ou página"
              aria-label="Buscar feedbacks"
            />
            <footer>
              <Filter
                name="status"
                label="Todos os estados"
                options={admin ? statuses : { active: 'Em curso', ...labels }}
              />
              <Filter
                name="kind"
                label="Tipo"
                options={{ feedback: 'Feedback', bug: 'Bug' }}
              />
              {admin && (
                <>
                  <Filter
                    name="priority"
                    label="Prioridade"
                    options={priorities}
                  />
                  <Filter
                    name="category"
                    label="Categoria"
                    options={Object.fromEntries(categories.map((x) => [x, x]))}
                  />
                  <Filter
                    name="device"
                    label="Dispositivo"
                    options={{
                      mobile: 'Celular ou tablet',
                      desktop: 'Desktop',
                    }}
                  />
                  <Filter
                    name="browser"
                    label="Navegador"
                    options={{
                      Chrome: 'Chrome',
                      Firefox: 'Firefox',
                      Edge: 'Edge',
                      Safari: 'Safari',
                      Outro: 'Outro',
                    }}
                  />
                  <Filter
                    name="owner"
                    label="Autor"
                    options={{ visitor: 'Visitante', member: 'Membro' }}
                  />
                  <Filter
                    name="media"
                    label="Anexos"
                    options={{
                      audio: 'Áudio',
                      capture: 'Captura',
                      image: 'Imagem',
                    }}
                  />
                  <Filter
                    name="days"
                    label="Período"
                    options={{ 1: 'Últimas 24h', 7: '7 dias', 30: '30 dias' }}
                  />
                </>
              )}
            </footer>
          </form>
          {matches?.length === 0 && (
            <p>
              {rows?.length
                ? 'Nenhum resultado para esses filtros.'
                : 'Ainda não há feedbacks.'}
            </p>
          )}
          {matches?.map((r) => (
            <button
              className="entry"
              disabled={busy}
              key={r.id}
              onClick={() => open(r.id)}
            >
              <span>
                <small>
                  #{r.protocol} · {r.kind === 'bug' ? 'Bug' : 'Feedback'} ·{' '}
                  {r.page_title} · {date(r.created_at)}
                </small>
                {r.summary?.slice(0, 130) || 'Mensagem de áudio'}
              </span>
              <span>
                {!admin && r.unread ? '● Nova resposta · ' : ''}
                {labels[r.status]}
              </span>
            </button>
          ))}
        </section>
      ) : (
        <section>
          <header>
            <button
              disabled={busy}
              onClick={() => {
                view(undefined)
                filter({})
              }}
            >
              ← Voltar
            </button>
            <h2>
              #{item.protocol} · {labels[item.status]}
            </h2>
          </header>
          <small>
            {date(item.created_at)} {admin && (item.author || 'Visitante')}
          </small>
          <a href={item.page_path}>{item.page_title}</a>
          {item.passage && (
            <>
              <blockquote>{item.passage}</blockquote>
              <a
                href={item.page_path + '#atr-trecho'}
                onClick={() =>
                  sessionStorage.setItem('atr-passage', item.passage)
                }
              >
                Abrir trecho{' '}
                {item.anchor?.section && '· ' + item.anchor.section}
              </a>
            </>
          )}
          <blockquote>{item.message || 'Mensagem de áudio'}</blockquote>
          {item.transcription && item.transcription !== item.message && (
            <p>Transcrição · {item.transcription}</p>
          )}
          {item.files.map((f) => (
            <Attachment
              key={f.slot}
              path={'?id=' + item.id + '&file=' + f.slot}
              admin={admin}
            />
          ))}
          {admin && (
            <>
              <details>
                <summary>Diagnóstico técnico</summary>
                <pre>
                  {JSON.stringify(item.diagnostic || 'Indisponível', null, 2)}
                </pre>
              </details>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void open(item.id, {
                    action: 'manage',
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  })
                }}
              >
                <footer>
                  <Filter
                    name="status"
                    label="Status"
                    options={statuses}
                    value={item.status}
                  />
                  <Filter
                    name="priority"
                    label="Prioridade"
                    options={priorities}
                    value={item.priority}
                  />
                  <Filter
                    name="category"
                    label="Categoria"
                    options={Object.fromEntries(categories.map((x) => [x, x]))}
                    value={item.category}
                  />
                  <input
                    name="duplicate"
                    type="number"
                    placeholder="Duplicado do nº"
                    aria-label="Duplicado do protocolo"
                  />
                  <button disabled={busy}>Salvar classificação</button>
                </footer>
              </form>
            </>
          )}
          <h2>Histórico</h2>
          {item.events.map((e) => (
            <article key={e.id}>
              <small>
                {actions[e.kind]} · {e.actor} {date(e.created_at)}
              </small>
              <p>{e.kind === 'status' ? labels[e.body] : e.body}</p>
              {admin && item.author && e.kind === 'draft' && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        'Autorizar o Codex a publicar exatamente esta resposta para o autor de #' +
                          item.protocol +
                          '?',
                      )
                    )
                      void open(item.id, { action: 'approval', body: e.body })
                  }}
                >
                  Autorizar publicação pelo Codex
                </button>
              )}
            </article>
          ))}
          {admin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                const action = (
                  e.nativeEvent as SubmitEvent
                ).submitter?.getAttribute('value')
                const body = new FormData(form).get('body')
                if (action === 'reply' && !confirm('Publicar para o autor?'))
                  return
                if (await open(item.id, { action, body })) form.reset()
              }}
            >
              <textarea
                name="body"
                required
                aria-label="Mensagem da administração"
                maxLength={5000}
              />
              <footer>
                <button disabled={busy} value="note">
                  Nota interna
                </button>
                <button disabled={busy} value="commit">
                  Vincular commit
                </button>
                {item.author && (
                  <button className="primary" disabled={busy} value="reply">
                    Publicar resposta
                  </button>
                )}
              </footer>
            </form>
          )}
        </section>
      )}
    </div>
  )
}
