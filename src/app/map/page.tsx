import { getMapEntries } from '@/db/queries/entities'
import { mapLocations, getPlaceMarker } from '@/lib/mapLocations'
import { entityTypeToCollection } from '@/app/admin/_lib/entityTypes'
import WorldMap from './WorldMap'

export const dynamic = 'force-dynamic'

export default async function MapPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const [entries, params] = await Promise.all([getMapEntries(), searchParams])
  const locations = mapLocations.map(location => ({
    ...location,
    pages: entries.filter(place => place.type === 'place' &&
      getPlaceMarker({ mapMarker: place.hasMarker ? place.marker : undefined }, place.slug)?.id === location.id
    ).map(({ name, slug }) => ({ name, slug })),
    readings: entries.flatMap(({ type, name, slug, references }) =>
      type !== 'session' && Array.isArray(references) && references.includes(location.id)
        ? [{ name, href: `/${entityTypeToCollection[type]}/${slug}` }] : []),
  }))
  return <WorldMap locations={locations} initialPlace={typeof params.place === 'string' ? params.place : undefined} />
}
