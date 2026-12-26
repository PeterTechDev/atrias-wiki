import { cache } from 'react'
import { isWikiDM, entityVisibility } from '@/lib/wikiPermissions'

export const getWikiRequestUser = cache(async () => (await import('./neonServer')).neonUser())

export const getWikiRequestDM = cache(async () => isWikiDM((await getWikiRequestUser())?.id))

export async function readVisibility(isDM?: boolean) {
  return entityVisibility(isDM ?? await getWikiRequestDM())
}
