'use client'
import { useEffect, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { Headphones } from 'lucide-react'

type Row = {
  id: string
  title: string
  createdAt: string
  kind: 'reply' | 'story' | 'original'
  excerpt: string
}
type Detail = { original: string; text: string; count: number }
const names = { reply: 'Resposta de Thaveus', story: 'Crônica', original: 'Relato original' }
async function get(query: string, signal: AbortSignal) {
  const r = await fetch('/api/wiki/thaveus/readings?' + query, {
    cache: 'no-store',
    signal,
  })
  if (!r.ok) throw Error()
  return r
}
function Player({ id }: { id: string }) {
  const [detail, setDetail] = useState<Detail>()
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    async function load() {
      const d: Detail = await (await get('id=' + id, controller.signal)).json()
      const parts: Blob[] = []
      for (let i = 0; i < d.count; i++)
        parts.push(await (await get('id=' + id + '&part=' + i, controller.signal)).blob())
      if (controller.signal.aborted) return
      url = URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }))
      setDetail(d)
      setSrc(url)
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id])
  if (failed) return <p role="alert">Áudio indisponível. Nenhuma nova leitura foi solicitada.</p>
  if (!src || !detail) return <p role="status">Abrindo áudio…</p>
  return (
    <div className="py-2">
      <audio
        aria-label="Leitura salva"
        controls
        src={src}
        className="w-full"
        onError={() => setFailed(true)}
      />
      <p className="whitespace-pre-wrap break-words">{detail.text}</p>
      {detail.original !== detail.text && (
        <details>
          <summary>Ver relato original</summary>
          <p className="whitespace-pre-wrap break-words">{detail.original}</p>
        </details>
      )}
    </div>
  )
}

export default function Readings({
  chapter,
  refresh = 0,
  onListen,
}: {
  chapter?: string
  refresh?: number
  onListen?: () => void
}) {
  const { user } = useAuth()
  if (!user) return null
  return <Library key={user.id + (chapter || '')} chapter={chapter} refresh={refresh} onListen={onListen} />
}

function Library({
  chapter,
  refresh,
  onListen,
}: {
  chapter?: string
  refresh: number
  onListen?: () => void
}) {
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    get('offset=' + offset + (chapter ? '&chapter=' + chapter : ''), controller.signal)
      .then((r) => r.json())
      .then((data) => {
        if (!controller.signal.aborted) {
          setRows(data)
          setError(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [offset, chapter, refresh])
  if (!rows.length && !error && !offset) return null
  if (error) return <small>Não foi possível consultar suas leituras salvas.</small>
  return (
    <details
      className="mb-5 rounded-xl border border-amber-900/20 bg-amber-50 p-4 text-slate-800"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">
        <Headphones aria-hidden="true" size={17} className="inline mr-2" />
        Minhas leituras
      </summary>
      <small>Privadas · Reproduzir um áudio salvo não usa créditos.</small>
      {open &&
        rows.slice(0, 10).map((row) => (
          <div key={row.id} className="py-3 border-b border-amber-900/15 break-words">
            <small>
              {names[row.kind]} · {new Date(row.createdAt).toLocaleDateString('pt-BR')}
            </small>
            <div className="font-semibold">{row.title}</div>
            <p>
              {row.excerpt}
              {row.excerpt.length === 120 ? '…' : ''}
            </p>
            <button
              type="button"
              className="text-teal-800 underline cursor-pointer"
              aria-expanded={selected === row.id}
              onClick={() => {
                onListen?.()
                setSelected(selected === row.id ? '' : row.id)
              }}
            >
              {selected === row.id ? 'Fechar áudio' : 'Abrir áudio'}
            </button>
            {selected === row.id && <Player id={row.id} />}
          </div>
        ))}
      {offset > 0 && (
        <button type="button" onClick={() => setOffset(offset - 10)}>
          Mais recentes
        </button>
      )}
      {rows.length > 10 && (
        <button type="button" onClick={() => setOffset(offset + 10)}>
          Mais antigas
        </button>
      )}
    </details>
  )
}
