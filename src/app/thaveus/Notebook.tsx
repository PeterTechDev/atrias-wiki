import { useEffect, useRef, useState } from 'react'
import type { Bookmark, Notebook, NotebookRow } from '@/lib/thaveusDraft'
import styles from './page.module.css'

type Request = <T>(body: object) => Promise<T>
export function useNotebook(request: Request, snapshot: Notebook | null) {
  const serialized = snapshot
    ? JSON.stringify(snapshot, (key, value) => (key === 'speech' ? undefined : value))
    : ''
  const [saved, setSaved] = useState('')
  const [problem, setProblem] = useState('')
  const [attempt, retry] = useState(0)
  const [copying, setCopying] = useState(false)
  const mark = useRef<Bookmark | null>(null)
  const [saving, setSaving] = useState(false)
  const running = useRef(false)
  const [tick, next] = useState(0)
  const [active, setActive] = useState(false)
  const dirty = serialized !== saved
  useEffect(() => {
    if (!dirty || running.current || problem) return
    const timer = setTimeout(async () => {
      running.current = true
      setSaving(true)
      try {
        const identity = mark.current ?? { id: crypto.randomUUID(), version: 0 }
        mark.current = identity
        if (!serialized) {
          if (identity.version) await request({ action: 'removeNotebook', ...identity })
          mark.current = null
        } else {
          mark.current = await request<Bookmark>({
            action: 'saveNotebook',
            ...identity,
            snapshot: JSON.parse(serialized),
          })
        }
        setSaved(serialized)
        setActive(!!serialized)
        setCopying(false)
      } catch (e) {
        setProblem((e as Error).message)
      } finally {
        running.current = false
        setSaving(false)
        next((v) => v + 1)
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [dirty, serialized, request, problem, attempt, tick])

  return {
    dirty: dirty || !!problem || saving,
    active: !!serialized || active || saving,
    load: (key: Bookmark, s: Notebook) => {
      mark.current = key
      setSaved(JSON.stringify(s))
      setActive(true)
      setProblem('')
    },
    bookmark: () => mark.current,
    status: problem ? (
      <div role="alert">
        Não consegui salvar. {problem}
        <button
          onClick={() => {
            setProblem('')
            retry((v) => v + 1)
          }}
        >
          Tentar novamente
        </button>
        {serialized && (
          <button
            onClick={() => {
              mark.current = null
              setSaved('')
              setCopying(true)
              setProblem('')
            }}
          >
            Salvar cópia
          </button>
        )}
      </div>
    ) : (
      <small aria-live="polite">
        {dirty || saving ? (copying ? 'Salvando cópia…' : 'Salvando…') : 'Salvo · Só você'}
      </small>
    ),
  }
}

export function Shelf({
  request,
  onResume,
  disabled,
}: {
  request: Request
  onResume: (b: Bookmark, n: Notebook) => void
  disabled: boolean
}) {
  const [list, setList] = useState<NotebookRow[]>([])
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let here = true
    request<NotebookRow[]>({ action: 'shelf' })
      .then((rows) => {
        if (here) setList(rows)
      })
      .catch(() => {
        if (here) setProblem('Não consegui abrir suas conversas salvas.')
      })
    return () => {
      here = false
    }
  }, [request])
  async function open(row: NotebookRow, erase = false) {
    if (erase && !confirm('Excluir esta conversa e o rascunho? As leituras salvas serão mantidas.')) return
    setBusy(true)
    setProblem('')
    try {
      if (erase) {
        await request({ action: 'removeNotebook', id: row.id, version: row.version })
        setList(list.filter((r) => r.id !== row.id))
      } else {
        const data = await request<Bookmark & { snapshot: Notebook }>({ action: 'resume', id: row.id })
        onResume({ id: data.id, version: data.version }, data.snapshot)
      }
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (!list.length && !problem) return null
  return (
    <details className={styles.shelf}>
      <summary>Retomar conversa · {list.length}</summary>
      {problem && <p role="alert">{problem}</p>}
      <fieldset disabled={disabled || busy}>
        {list.map((row) => (
          <div key={row.id} className={styles.bookmark}>
            <button onClick={() => open(row)}>
              <strong>{row.title}</strong>
              <small>
                {row.review ? 'Rascunho' : 'Conversa'} ·{' '}
                {new Date(row.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </small>
            </button>
            <button aria-label={'Excluir ' + row.title} onClick={() => open(row, true)}>
              Excluir
            </button>
          </div>
        ))}
      </fieldset>
    </details>
  )
}
