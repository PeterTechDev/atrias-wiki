import {ShareEntry} from '@/components/ShareEntry'
import DetailSky from '@/components/DetailSky'
import {placeStamp} from '@/lib/galleryStamp'
import { GameRules } from '@/components/GameRules'
import { isGameSection } from '@/lib/gameRules'
import { WikiText } from '@/components/WikiText'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@iconify/react'
import { getEntitiesByType, getEntityBySlug } from '@/db/queries/entities'
import type { PlaceData } from '@/types/entities'
import { atlasCrop, getPlaceContent, getPlaceMaps } from '@/lib/placeContent'
import WikiImage from '@/components/WikiImage'
import { getCharacterMedia, isMediaUrl } from '@/lib/characterMedia'
import { getPlaceMarker } from '@/lib/mapLocations'
import ImageGallery from '@/components/ImageGallery'
import { WikiContributionActions } from '@/components/WikiContributionActions'
import { WikiFavoriteButton } from '@/components/WikiFavoriteButton'
import { WikiLastEdited } from '@/components/WikiLastEdited'
import styles from './place.module.css'

export const dynamic = 'force-dynamic'

function Paragraphs({ text }: { text: string }) {
  return <>{text.split(/\r?\n/).filter(line => line.trim()).map((line, index) => <p key={index}><WikiText text={line} /></p>)}</>
}

export default async function PlacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const entity = await getEntityBySlug('place', slug)
  if (!entity) notFound()
  const data = (entity.data ?? {}) as PlaceData
  const content = getPlaceContent(data, entity.description ?? '')
  const [lead, ...paragraphs] = content.intro.split(/\r?\n/).filter(line => line.trim())
  const continuation = paragraphs.join('\n')
  const stamp = placeStamp({slug,name:entity.name,kind:data.type})
  const media = getCharacterMedia(data, entity.image)
  const maps = getPlaceMaps(data)
  const marker = getPlaceMarker(data, slug)
  const crop = atlasCrop(maps[0], marker?.coords)
  const gallery = crop ? maps.slice(1) : maps
  const residents = data.residents ?? []
  const characters = residents.some(resident => resident.characterSlug) ? await getEntitiesByType('character') : []
  const allSections = [
    ...content.sections,
    ...(data.function ? [{ title: 'Função', content: data.function }] : []),
    ...(data.design ? [{ title: 'Arquitetura', content: data.design }] : []),
  ].filter(section => section.title && section.content)
  // Keep existing deep links stable even when a rules section precedes the story.
  const indexed = allSections.map((section, index) => ({ ...section, id: `secao-${index + 1}` }))
  const sections = indexed.filter(section => !isGameSection(section))
  const rules = indexed.filter(isGameSection)
  const facts = [
    { label: 'População', value: data.population },
    { label: 'Governo', value: data.government },
    { label: 'Clima', value: data.climate },
  ].filter(fact => fact.value)
  const landmarks = (data.notableLocations ?? []).filter(Boolean)
  const navigation = [
    ...(continuation ? [{ id: 'contexto', title: 'Visão geral' }] : []),
    ...sections.map(({ id, title }) => ({ id, title })),
    ...(residents.length ? [{ id: 'pessoas', title: 'Pessoas' }] : []),
    ...(landmarks.length ? [{ id: 'locais', title: 'Locais de interesse' }] : []),
    ...(maps.length ? [{ id: 'mapas', title: 'Mapas' }] : []),
  ]
  const compact = crop && !gallery.length && !media.length && !facts.length && lead && navigation.length === 1
  return <main id="inicio" className={styles.page}>
    <div className={compact ? `${styles.container} ${styles.compact}` : styles.container}>
      <div className={styles.banner}>
        <DetailSky image={media.find(item => item.type === 'image')?.src} coords={marker?.coords} />
        <nav aria-label="Caminho da página" className={styles.breadcrumb}><Link href="/">Início</Link><span aria-hidden="true">/</span><Link href="/places">Lugares</Link><span aria-hidden="true">/</span><span aria-current="page">{entity.name}</span></nav>
        <div className={styles.heading}><h1>{entity.name}</h1>{(data.type || data.region) && <p className={styles.location}>{[data.type, data.region].filter(Boolean).join(' · ')}</p>}</div>
      </div>
      <header className={styles.identity}>
        {lead && <div id="visao-geral" className={`${styles.intro} ${styles.prose}`}><Paragraphs text={lead} /></div>}
        <div className={styles.actions}>
          {marker && <Link href={`/map?place=${encodeURIComponent(slug)}`} className={styles.mapLink}><Icon icon="mdi:map-marker-outline" aria-hidden="true" />Ver no mapa de Átrias</Link>}
          <WikiFavoriteButton entityId={entity.id} /><ShareEntry entity={entity}/><WikiContributionActions collection="places" slug={slug} entityId={entity.id} subtle enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} />
        </div>
      </header>
      {!!media.length && <div className={styles.cover}><ImageGallery stamp={stamp} inscription={entity.name} media={media} name={entity.name} /></div>}
      {!!facts.length && <dl className={styles.facts} aria-label="Ficha do lugar">{facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
      {navigation.length > 1 && <nav aria-label="Nesta página" className={styles.sectionNav}><span>Nesta página</span><div>{navigation.map(section => <a key={section.id} href={`#${section.id}`}>{section.title}</a>)}</div></nav>}
      {!lead && !sections.length && <p className={styles.empty}>A descrição deste lugar ainda não foi registrada.</p>}
      {(continuation || !!sections.length) && <div className={styles.reading}>
        {continuation && <section id="contexto" className={styles.section}><h2>Visão geral</h2><div className={styles.prose}><Paragraphs text={continuation} /></div></section>}
        {sections.map(section => <section key={section.id} id={section.id} className={styles.section}><h2>{section.title}</h2><div className={styles.prose}><Paragraphs text={section.content} /></div></section>)}
      </div>}
      {!!residents.length && <section id="pessoas" className={styles.people}>
        <h2>Pessoas de {entity.name}</h2>
        <div className={styles.peopleGrid}>{residents.map((resident, index) => {
          const character = characters.find(character => character.slug === resident.characterSlug)
          const portrait = resident.image || (character ? getCharacterMedia(character.data ?? {}, character.image).find(item => item.type === 'image')?.src : undefined)
          return <article key={index} className={styles.person}>
            {isMediaUrl(portrait) && <WikiImage variant="icon" src={portrait} alt={`Retrato de ${resident.name}`} width={112} height={128} loading="lazy" />}
            <div><h3>{character ? <Link href={`/characters/${character.slug}`}>{resident.name}<Icon icon="mdi:arrow-top-right" aria-hidden="true" /></Link> : resident.name}</h3>
              {resident.role && <p className={styles.role}>{resident.role}</p>}
              {resident.description && <div className={styles.personDescription}><Paragraphs text={resident.description} /></div>}
              {!resident.characterSlug && <Link className={styles.createLink} href={`/wiki/characters/new?name=${encodeURIComponent(resident.name)}`}>Criar página de personagem</Link>}
            </div>
          </article>
        })}</div>
      </section>}
      {!!landmarks.length && <section id="locais" className={styles.section}><h2>Locais de interesse</h2><ul className={styles.landmarks}>{landmarks.map((place, index) => <li key={index}>{place}</li>)}</ul></section>}
      {!!maps.length && <section id="mapas" className={styles.maps}>
        <div className={styles.mapHeading}>
          <h2>{crop && !gallery.length ? 'Localização em Átrias' : 'Mapas do lugar'}</h2>
          {crop && <a href={maps[0].src} target="_blank" rel="noopener noreferrer">Abrir mapa completo<Icon icon="mdi:open-in-new" aria-hidden="true" /></a>}
        </div>
        {crop && <figure className={styles.atlas}>
          <ImageGallery stamp={stamp} inscription={entity.name} name={`Mapa de ${entity.name}`} media={[{...maps[0],focus:{x:crop.x/8192,y:crop.y/7842,width:crop.w/8192,height:crop.h/7842,aspect:crop.w/crop.h}}]}>
          <svg role="img" aria-label={maps[0].alt || entity.name} viewBox={`${crop.x} ${crop.y} ${crop.w} ${crop.h}`}>
            <image href={maps[0].src} width="8192" height="7842" />
          </svg>
          </ImageGallery>
          {(maps[0].caption || maps[0].credit) && <figcaption>{maps[0].caption}{maps[0].credit && <span> Crédito: {maps[0].credit}</span>}</figcaption>}
        </figure>}
        {!!gallery.length && <ImageGallery stamp={stamp} inscription={entity.name} media={gallery} name={`Mapas — ${entity.name}`} />}
      </section>}
      {!!rules.length && <div className="col-span-full min-w-0">
        {rules.map(section => <div key={section.id} id={section.id} className="scroll-mt-6">
          <GameRules title={section.title} text={section.content} />
        </div>)}
      </div>}
      <div className={styles.endmatter}><WikiLastEdited entity={entity} /><div><Link href="/places"><Icon icon="mdi:arrow-left" aria-hidden="true" />Todos os lugares</Link><a href="#inicio">Voltar ao início<Icon icon="mdi:arrow-up" aria-hidden="true" /></a></div></div>
    </div>
    <footer className={styles.footer}><span className="font-cinzel">Wiki Átrias</span><p>As crônicas de Átrias são escritas pelo sangue dos heróis e as lágrimas dos caídos.</p></footer>
  </main>
}
