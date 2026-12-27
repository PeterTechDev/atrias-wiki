import { getEntitiesByType } from '@/db/queries/entities'
import { WikiArchive } from '@/components/WikiArchive'
import type { PlaceData } from '@/types/entities'
import { getPlaceMarker } from '@/lib/mapLocations'
import { getPlaceContent } from '@/lib/placeContent'

export const dynamic = 'force-dynamic'

export default async function ArchivePage() {
  const entities = await getEntitiesByType('place')
  const entries = entities.map((e) => {
    const data = (e.data ?? {}) as PlaceData
    const marker = getPlaceMarker(data, e.slug)
    return {
      slug: e.slug, name: e.name, description: getPlaceContent(data, e.description ?? '').intro || e.description,
      marker: marker && { id: marker.id, coords: marker.coords },
      metadata: [data.type, data.region],
    }
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return <WikiArchive title="Lugares" subtitle="Reinos, cidades e terras misteriosas" icon="game-icons:castle" collection="places" entries={entries} />
}
