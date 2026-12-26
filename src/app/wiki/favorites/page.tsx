'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { favoriteRequest } from '@/lib/wikiFavorites'
import { wikiLinkText } from '@/lib/wikiLinks'
import { filterFavorites } from '@/lib/filterFavorites'

type Favorite = { id: string; slug: string; name: string; type: string; description: string | null; archivedAt: string | null }
const paths: Record<string, string> = { character: 'characters', place: 'places', faction: 'factions', item: 'items', lore: 'lore', monster: 'monsters', deity: 'deities' }
const labels: Record<string, string> = { character: 'Personagem', place: 'Lugar', faction: 'Facção', item: 'Item', lore: 'Lore', monster: 'Monstro', deity: 'Divindade' }

export default function FavoritesPage() {
  const { user, loading } = useAuth()
  return <main className="min-h-screen bg-zinc-900 px-4 py-8 text-zinc-100 selection:bg-amber-300 selection:text-zinc-950 sm:px-8"><div className="mx-auto max-w-3xl">
    <Link href="/" className="inline-flex min-h-11 items-center rounded text-amber-400 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400">Início</Link>
    <h1 className="mt-4 font-cinzel text-3xl font-bold text-amber-400">Favoritos</h1>
    {loading ? <p role="status" className="mt-6">Carregando conta…</p> : !user || user.is_anonymous ? <div className="mt-6">
      <p className="text-zinc-300">Entre na sua conta para acessar suas páginas favoritas.</p>
      <Link href="/login?next=/wiki/favorites" className="mt-4 inline-flex min-h-11 items-center rounded px-3 text-amber-400 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-amber-400">Entrar para ver favoritos</Link>
    </div> : <Favorites key={user.id} userId={user.id} />}
  </div></main>
}

const action = 'min-h-11 rounded px-3 text-sm text-amber-300 underline underline-offset-4 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50'
const field = 'mt-1 block min-h-11 w-full rounded-md border border-zinc-600 bg-zinc-800 px-2 text-base text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400'

function Favorites({ userId }: { userId: string }) {
  const [items, setItems] = useState<Favorite[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [order, setOrder] = useState('recent')
  const [busy, setBusy] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ item: Favorite; index: number } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [restored, setRestored] = useState<Favorite | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const feedback = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    void favoriteRequest(userId).then(data => {
      if (active) setItems(data.favorites)
    }).catch(() => {
      if (active) setLoadFailed(true)
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [userId, attempt])

  useEffect(() => {
    if (!busy) feedback.current?.focus()
  }, [removed, restored, failure, busy])

  if (loading) return <p role="status" className="mt-6">Carregando…</p>
  if (loadFailed) return <div role="alert" className="mt-4 text-red-300">
    <p>Não foi possível carregar os favoritos.</p>
    <button type="button" className={action} onClick={() => {
      setLoadFailed(false)
      setLoading(true)
      setAttempt(value => value + 1)
    }}>Recarregar favoritos</button>
  </div>

  const results = filterFavorites(items, query, type, order)
  const filtered = Boolean(query || type)

  function clearFilters() {
    setQuery('')
    setType('')
    search.current?.focus()
  }

  async function update(item: Favorite, undo: boolean) {
    setBusy(item.id)
    setFailure(null)
    setRestored(null)
    try {
      await favoriteRequest(userId, `/${item.id}`, undo ? 'PUT' : 'DELETE')
      if (undo) {
        // A new favorite is first in the API's most-recent-first order.
        setItems(current => [item, ...current])
        setRemoved(null)
        setRestored(item)
      } else {
        setItems(current => current.filter(entry => entry.id !== item.id))
        setRemoved({ item, index: results.indexOf(item) })
      }
    } catch {
      setFailure(item.id)
    } finally {
      setBusy(null)
    }
  }

  const rows = results.map(item => (
    <li key={item.id} className="rounded-xl border border-zinc-700 bg-zinc-800 p-4 sm:p-5">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:gap-6">
        <div className="min-w-0 flex-1 self-stretch">
          <h2 className="break-words text-lg font-semibold"><Link href={item.archivedAt ? `/wiki/${paths[item.type]}/${item.slug}` : `/${paths[item.type]}/${item.slug}`} className="rounded text-amber-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400">{item.name}</Link></h2>
          <p className="mt-1 text-xs text-zinc-400">{labels[item.type]}{item.archivedAt && <span className="ml-2 text-amber-400">Arquivada</span>}</p>
          {item.description && <p className="mt-2 line-clamp-2 break-words text-sm leading-6 text-zinc-300">{wikiLinkText(item.description)}</p>}
        </div>
        <button type="button" onClick={() => update(item, false)} disabled={!!busy} aria-label={`${busy === item.id ? 'Removendo' : 'Remover'} ${item.name} dos favoritos`} className="min-h-11 shrink-0 rounded-md px-3 text-sm text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:opacity-50">{busy === item.id ? 'Removendo…' : 'Remover dos favoritos'}</button>
      </div>
      {failure === item.id && <div ref={feedback} tabIndex={-1} role="alert" className="mt-2 text-red-300">
        Não foi possível remover o favorito.
        <button type="button" className={action} onClick={() => update(item, false)}>Tentar remover novamente</button>
      </div>}
    </li>
  ))

  if (removed) {
    const { item, index } = removed
    rows.splice(index, 0, <li key="undo" role="presentation">
      <div ref={failure && failure !== item.id ? null : feedback} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-800 px-4 py-2 focus-visible:outline-2 focus-visible:outline-amber-400">
        <p role="status" className="min-w-0 break-words">{item.name} saiu dos favoritos.</p>
        <button type="button" className={action} disabled={!!busy} onClick={() => update(item, true)}>
          {busy === item.id ? 'Restaurando…' : 'Desfazer'}
        </button>
        {failure === item.id && <p role="alert" className="w-full text-red-300">Não foi possível restaurar. Tente desfazer novamente.</p>}
      </div>
    </li>)
  }

  return <>
    {items.length > 0 && <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <label className="col-span-2 text-sm text-zinc-300 sm:col-span-1">
          Buscar nos favoritos
          <input ref={search} type="search" placeholder="Nome da página" value={query}
            onChange={event => setQuery(event.target.value)} className={field} />
        </label>
        <label className="text-sm text-zinc-300">
          Tipo
          <select className={field} value={type} onChange={event => setType(event.target.value)}>
            <option value="">Todos</option>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm text-zinc-300">
          Ordenar por
          <select className={field} value={order} onChange={event => setOrder(event.target.value)}>
            <option value="recent">Mais recentes</option>
            <option value="name">Nome (A–Z)</option>
          </select>
        </label>
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between text-sm text-zinc-300">
        <p role="status">{filtered ? `${results.length} de ` : ''}{items.length} {items.length === 1 ? 'favorito' : 'favoritos'}</p>
        {filtered && <button type="button" className={action} onClick={clearFilters}>Limpar filtros</button>}
      </div>
      {!results.length && <p className="my-4">Nenhuma página corresponde aos filtros.</p>}
    </>}
    {restored && <div ref={feedback} tabIndex={-1} role="status" className="my-3 break-words text-amber-300">
      {restored.name} voltou aos favoritos.
    </div>}
    {rows.length > 0 && <ul className="mt-3 space-y-3">{rows}</ul>}
    {!items.length && <div className="mt-8">
      <p className="text-zinc-300">Você não tem páginas favoritas.</p>
      <p className="mt-2 text-sm text-zinc-400">Abra uma página e use a estrela “Favoritar” para encontrá-la aqui.</p>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded px-3 text-amber-400 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-amber-400">Explorar a wiki</Link>
    </div>}
  </>
}
