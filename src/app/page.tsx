import AddRecord from '@/components/AddRecord'
import { fullArtwork, controlBelowArt } from '@/lib/artwork'
import CharacterCarousel from './CharacterCarousel'
import WikiImage from '@/components/WikiImage'
import Link from 'next/link'
import { Icon } from '@iconify/react'
import Pedraluna from './Pedraluna'
import LibraryLight from './LibraryLight'
import HomeAtlas from './HomeAtlas'
import { getPlaceMarker } from '@/lib/mapLocations'
import { getEntityCounts, getEntitiesByType } from '@/db/queries/entities'
import { getCharacterMedia } from '@/lib/characterMedia'
import { getPlaceContent } from '@/lib/placeContent'
import { wikiLinkText } from '@/lib/wikiLinks'
import type { PlaceData } from '@/types/entities'
import styles from './home.module.css'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const [stats, places, characters, factions] = await Promise.all([
    getEntityCounts(), getEntitiesByType('place'), getEntitiesByType('character'), getEntitiesByType('faction'),
  ])
  const stops = ['skelligard', 'skeld', 'abrigo-de-solaria'].flatMap(slug => {
    const place = places.find(item => item.slug === slug)
    if (!place) return []
    const data = (place.data ?? {}) as PlaceData
    const marker = getPlaceMarker(data, slug)
    if (!marker) return []
    return [{ slug, name: place.name, coords: marker.coords,
      intro: wikiLinkText(getPlaceContent(data, place.description ?? '').intro) || marker.description }]
  })
  const portraits = ['idris-rucandel', 'thaveus']
  const selected = portraits.flatMap(slug => characters.filter(item => item.slug === slug))
  const featured = [...selected, ...characters.filter(item => !portraits.includes(item.slug))]
    .flatMap(character => {
      const image = getCharacterMedia(character.data ?? {}, character.image).find(item => item.type === 'image')
      if (!image) return []
      const portrait = fullArtwork(image)
      return selected.includes(character) || controlBelowArt(portrait.src) ? [{ character, portrait }] : []
    })
  const navigation = [
    { title: 'O mundo', links: [
      { label: 'Personagens', href: '/characters', count: stats.characters },
      { label: 'Lugares', href: '/places', count: stats.places },
      { label: 'Divindades', href: '/deities', count: stats.deities },
      { label: 'Facções', href: '/factions', count: stats.factions },
      { label: 'Itens', href: '/items', count: stats.items },
    ] },
    { title: 'O acervo', links: [
      { label: 'Conhecimento', href: '/lore', count: stats.lore },
      { label: 'Criaturas', href: '/monsters', count: stats.monsters },
      { label: 'Outros registros', href: '/others', count: stats.others },
    ] },
    { title: 'À mesa', links: [
      { label: 'Sessões', href: '/sessions' },
      { label: 'Linha do tempo', href: '/timeline' },
      { label: 'Mesa de dados', href: '/dice' },
    ] },
  ]

  return <main className={styles.page}>
    <section className={styles.hero} aria-labelledby="home-title">
      <LibraryLight />
      <svg className={styles.orbit} viewBox="0 0 600 600" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="300" cy="300" r="275" strokeOpacity=".45" />
        <circle cx="300" cy="300" r="263" strokeDasharray="1 10.476" strokeWidth="7" />
        <circle cx="300" cy="300" r="252" strokeOpacity=".3" />
        <g className={styles.starlight} strokeLinecap="round">
          {[0, 180].map(angle => (
            <g key={angle} transform={`rotate(${angle} 300 300)`}>
              <circle cx="300" cy="300" r="275" pathLength="100" strokeDasharray="7 93" strokeOpacity=".35" />
              <circle cx="300" cy="300" r="275" pathLength="100" strokeDasharray="2 98" strokeWidth="1.5" />
              <path d="M575 291L576.6 298.4L582 300L576.6 301.6L575 309L573.4 301.6L568 300L573.4 298.4Z" fill="#fff5cc" stroke="none" />
            </g>
          ))}
        </g>
        {Array.from({ length: 12 }, (_, index) => <g key={index} transform={`rotate(${index * 30} 300 300)`}>
          <path d="M300 11L304 25L300 39L296 25Z" fill={index % 3 ? '#0a1628' : 'currentColor'} />
          <path d="M300 48V63" />
        </g>)}
      </svg>
      <div className={styles.heroContent}>
        <h1 id="home-title">Wiki Átrias</h1>
        <p className={styles.subtitle}>Desvende as crônicas de Átrias.</p>
        <div className={styles.actions}>
          <Link href="/browse" className={`wiki-spark ${styles.primary}`}><Icon icon="game-icons:book-cover" aria-hidden="true" />Explorar os arquivos</Link>
          <Link href="/map" className={`wiki-spark ${styles.secondary}`}><Icon icon="game-icons:treasure-map" aria-hidden="true" />Ver o mapa do mundo</Link>
          <Link href="/dice" className={`wiki-spark ${styles.secondary}`}><Icon icon="game-icons:rolling-dices" aria-hidden="true" />Mesa de Dados</Link>
        </div>
      </div>
      <Link href="#arquivos" className={styles.scrollHint} aria-label="Ver categorias dos arquivos"><Icon icon="mdi:arrow-down" aria-hidden="true" /></Link>
    </section>

    <div id="arquivos" className={`${styles.container} ${styles.directory}`}>
      {navigation.map(group => <nav key={group.title} aria-label={group.title}>
        <h2>{group.title}</h2>
        <ul>{group.links.map(link => <li key={link.href}>
          <Link href={link.href}><span>{link.label}</span><span className={styles.count}>{'count' in link ? (link.count === 0 ? 'Sem registros' : link.count) : <Icon icon="mdi:arrow-right" aria-hidden="true" />}</span></Link>
        </li>)}</ul>
      </nav>)}
    </div>

    <section className={styles.places} aria-labelledby="places-title">
      <div className={styles.container}>
        <div className={styles.sectionHeading}><h2 id="places-title">Lugares em destaque</h2><Link href="/places">Todos os lugares <Icon icon="mdi:arrow-right" aria-hidden="true" /></Link></div>
        {stops.length ? <HomeAtlas stops={stops} /> : <p>Explore os lugares no <Link href="/map">mapa do mundo</Link>.</p>}
      </div>
    </section>

    <section className={styles.section} aria-labelledby="characters-title">
      <div className={`${styles.container} ${styles.sectionHeading}`}><h2 id="characters-title">Personagens em destaque</h2><Link href="/characters">Todos os personagens <Icon icon="mdi:arrow-right" aria-hidden="true" /></Link></div>
      <CharacterCarousel>
        {featured.map(({ character, portrait }) => {
          return <Link key={character.id} href={`/characters/${character.slug}`} aria-label={`Conhecer ${character.name}`} className={`wiki-card ${styles.character}`}>
            {portrait && <div className={styles.frame}><WikiImage src={portrait.src} alt={portrait.alt || `Retrato de ${character.name}`} width={480} height={560} loading="lazy" className={styles.portrait} /></div>}
            <div className={styles.characterText}><h3>{character.name}</h3><p>{wikiLinkText(character.description ?? '') || 'A história deste personagem ainda não foi registrada.'}</p><span className={styles.readLink}>Conhecer {character.name} <Icon icon="mdi:arrow-right" aria-hidden="true" /></span></div>
          </Link>
        })}
        {!featured.length && <p className={styles.empty}>Veja todos os personagens nos arquivos.</p>}
      </CharacterCarousel>
    </section>

    <section className={`${styles.container} ${styles.section} ${styles.factions}`} aria-labelledby="factions-title">
      <div className={styles.sectionHeading}><h2 id="factions-title">Ordens e facções</h2><Link href="/factions">Todas as facções <Icon icon="mdi:arrow-right" aria-hidden="true" /></Link></div>
      <div className={styles.factionList}>
        {factions.slice(0, 3).map(faction => <Link key={faction.id} href={`/factions/${faction.slug}`} aria-label={`Conhecer ${faction.name}`} className={`wiki-card ${styles.faction}`}>
          <Icon icon="game-icons:rally-the-troops" className={styles.factionIcon} aria-hidden="true" />
          <div><h3>{faction.name}</h3><p>{wikiLinkText(faction.description ?? '') || 'A história desta facção ainda não foi registrada.'}</p><span className={styles.readLink}>Conhecer {faction.name} <Icon icon="mdi:arrow-right" aria-hidden="true" /></span></div>
        </Link>)}
        {!factions.length && <p className={styles.empty}>Ainda não há facções registradas. Consulte as outras categorias nos arquivos.</p>}
      </div>
    </section>

    <section className={styles.about} aria-labelledby="about-title">
      <div className={`${styles.container} ${styles.aboutContent}`}>
        <div><h2 id="about-title">O arquivo continua com a mesa.</h2><p>A Wiki Átrias reúne o universo criado pelo Mestre e os registros das campanhas. São <strong className={styles.total}>{stats.total}</strong> entradas para consultar e explorar, mesmo sem uma conta.</p></div>
        <div className={styles.contribute}>
          {process.env.WIKI_EDITING_ENABLED !== 'false' ? <><p>Para contribuir, entre na sua conta e abra a página que deseja editar, ou adicione um novo registro.</p><AddRecord className={`wiki-spark ${styles.secondary}`}>Adicionar registro <Icon icon="mdi:arrow-right" aria-hidden="true" /></AddRecord></> : <><p>Encontre um nome, um lugar ou uma história para continuar sua leitura.</p><Link href="/search" className={`wiki-spark ${styles.secondary}`}>Pesquisar na wiki <Icon icon="mdi:arrow-right" aria-hidden="true" /></Link></>}
        </div>
      </div>
    </section>

    <footer className={styles.footer}><div className={styles.container}>
      <p>© 2026 Wiki Átrias. Átrias, cenário de campanha de D&amp;D por Rafael Marchiori.</p>
      <nav aria-label="Links do rodapé"><Link href="/browse">Arquivos</Link><Link href="/search">Pesquisar</Link><Link href="/login">Minha conta</Link></nav>
    </div>
      <Pedraluna />
    </footer>
  </main>
}
