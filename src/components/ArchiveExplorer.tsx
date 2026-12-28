'use client'

import Link from 'next/link'
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronRight, Map as MapIcon, Search } from 'lucide-react'
import { wikiLinkText } from '@/lib/wikiLinks'
import WikiImage from './WikiImage'
import { filterArchiveEntries, LinkFeedback, type ArchiveEntry } from './WikiArchiveList'
import { ChronicleArt, Monogram } from './ChronicleArt'
import s from './ArchiveExplorer.module.css'

type Props = {
  collection: 'characters' | 'places' | 'deities' | 'factions' | 'items' | 'monsters' | 'lore' | 'others'
  entries: ArchiveEntry[]
  title: string
  subtitle: string
  actions: ReactNode
}

function Opening({ title, subtitle, collection }: Props) {
  const places = collection === 'places'
  if (collection !== 'places' && collection !== 'characters') return <header className={s.opening}>
    <ChronicleArt kind={collection} />
    <div className={s.wrap}>
      <nav aria-label="Navegação estrutural"><Link href="/browse">Arquivos</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">{title}</span></nav>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
  </header>
  return <header className={s.opening}>
    <div className={places ? s.harbour : s.light} />
    <svg className={s.dial} viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="200" cy="200" r="188" />
      <circle cx="200" cy="200" r="176" strokeDasharray="1 8.215" strokeWidth="8" />
      <circle cx="200" cy="200" r="164" />
      {Array.from({length: 12}, (_,i) => <path key={i} transform={`rotate(${30*i} 200 200)`} d="M200 2l4 10-4 10-4-10z" fill="currentColor" />)}
    </svg>
    {!places && <div className={s.knight} />}
    <div className={s.wrap}>
      <nav aria-label="Navegação estrutural"><Link href="/browse">Arquivos</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">{title}</span></nav>
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {places && <Link className={s.mapLink} href="/map"><MapIcon size={19} aria-hidden="true"/>Explorar o mapa</Link>}
    </div>
  </header>
}

function Portrait({ entry }: { entry: ArchiveEntry }) {
  const miniature = entry.image?.includes('/solaria/')
  return <div className={miniature || !entry.image ? s.medallion : s.portrait}>
    {entry.image ? <WikiImage variant="list" src={entry.image} loading="lazy" width={260} height={320} alt="" />
      : <span aria-hidden="true">{entry.name[0]}</span>}
  </div>
}

function Atlas({ entry }: { entry: ArchiveEntry }) {
  const point = entry.marker?.coords
  const [x,y] = point ?? [4096,3921]
  return <aside className={s.atlas} aria-label="Localização no mapa">
    <div className={s.window}>
      <div className={s.sheet} style={{ transform: `translate3d(${-100*x/8192}%, ${-100*y/7842}%,0)` }}>
        <WikiImage src="/images/maps/home-atlas.webp" alt="" width={3840} height={3676}/>
      </div>
      {point && <span key={entry.slug} className={s.pin} />}
    </div>
    <Link href={point ? '/map?place=' + encodeURIComponent(entry.slug) : '/map'}>
      {point ? entry.name : 'Mapa de Átrias'} <ArrowUpRight aria-hidden="true" size={20}/>
    </Link>
  </aside>
}

const EntryRow = memo(function EntryRow({ entry, collection, current, index, setActive }: {
  entry: ArchiveEntry
  collection: Props['collection']
  current: boolean
  index: number
  setActive: (index: number) => void
}) {
  const places = collection === 'places'
  return <li className="wiki-card wiki-card-wide" data-current={current}
    onPointerEnter={places ? event => { if (event.pointerType === 'mouse') setActive(index) } : undefined}
    onFocus={places ? () => setActive(index) : undefined}>
    {(collection !== 'places' && collection !== 'characters') && !entry.image
      ? <Monogram name={entry.name} kind={collection} />
      : !places && <Portrait entry={entry} />}
    <div className={s.copy}>
      <h2><Link href={`/${collection}/${entry.slug}`}>{entry.name}<LinkFeedback /></Link></h2>
      {entry.metadata?.some(Boolean) && <p className={s.meta}>{entry.metadata.filter(Boolean).join(' · ')}</p>}
      <p className={s.summary}>{wikiLinkText(entry.description || 'Registro sem descrição.')}</p>
    </div>
    <ArrowUpRight className={s.arrow} size={20} aria-hidden="true"/>
      </li>
})

function Results({ entries, collection }: Pick<Props, 'entries' | 'collection'>) {
  const places = collection === 'places'
  const list = useRef<HTMLUListElement>(null)
  const [active, setActive] = useState(0)
  useEffect(() => {
    if (!places) return
    const rows = list.current!.children
    let frame = 0
    function sync() {
      frame = 0
      const line = innerHeight * (innerWidth <= 760 ? .63 : .46)
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 1) {
        setActive(rows.length - 1)
        return
      }
      // Ordered rows let us find the reading position without measuring the full atlas.
      let lo = 0, hi = rows.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (rows[mid].getBoundingClientRect().bottom < line) lo = mid + 1
        else hi = mid
      }
      setActive(lo)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(sync)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [places, entries])

  return <div className={places ? s.geography : s.gallery} data-archive={collection}>
    {places && <Atlas entry={entries[active] ?? entries[0]} />}
    <ul ref={list}>
      {entries.map((entry, index) => <EntryRow key={entry.slug} entry={entry} collection={collection}
        index={index} current={places && active === index} setActive={setActive} />)}
    </ul>
  </div>
}

export default function ArchiveExplorer(props: Props) {
  const { entries, collection, actions } = props
  const [query, setQuery] = useState('')
  const visible = useMemo(() => filterArchiveEntries(entries, query), [entries, query])
  const tools = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = tools.current
    if (!bar) return
    const observer = new ResizeObserver(() => {
      bar.parentElement!.style.setProperty('--bar-height', bar.offsetHeight + 'px')
    })
    observer.observe(bar)
    return () => observer.disconnect()
  }, [collection, entries.length])
  function search(value: string) {
    const bar = tools.current!
    if (bar.parentElement!.getBoundingClientRect().top < 0) bar.parentElement!.scrollIntoView({ block: 'start', behavior: 'instant' })
    setQuery(value)
  }
  return <main className={s.page}>
    <Opening {...props} />
    {collection === 'others' && !entries.length ? <section className={s.blank}>
      <Monogram name="Outros" kind="others" />
      <h2>Ainda não há registros nesta categoria.</h2>
      <div>{actions}<Link href="/browse">Explorar os arquivos <ArrowUpRight size={18} aria-hidden="true"/></Link></div>
    </section> : <>
    <section className={s.wrap} aria-label="Registros">
      <div className={s.tools} ref={tools}>
        <label><Search size={20} aria-hidden="true"/>
          <input id="archive-search" type="search" aria-label="Buscar por nome" placeholder={({ places: 'Buscar lugar…', characters: 'Buscar personagem…', factions: 'Buscar facção…', items: 'Buscar item…', monsters: 'Buscar criatura…', lore: 'Buscar conhecimento…', others: 'Buscar registro…', deities: 'Buscar divindade…' })[collection]}
            value={query} onChange={event => search(event.target.value)} />
        </label>
        <p role="status">{visible.length} de {entries.length} {entries.length === 1 ? 'registro' : 'registros'} · A–Z</p>
        {actions}
      </div>
      {visible.length ? <Results entries={visible} collection={collection} /> : <div className={s.empty}>
        <p>{entries.length ? 'Nenhum registro corresponde à busca.' : 'Ainda não há registros nesta categoria.'}</p>
        {entries.length > 0 && <button onClick={() => {search(''); document.getElementById('archive-search')?.focus()}}>Limpar busca</button>}
      </div>}
    </section>
    </>}
  </main>
}
