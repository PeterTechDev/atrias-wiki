import type { Entity } from '@/db/schema'
import { entityTypeToCollection } from '@/app/admin/_lib/entityTypes'
import { publicEntry,validSlug } from '@/lib/shareEntry'
import ShareCharacter from './ShareCharacter'

export function ShareEntry({entity}:{entity:Entity}) {
  if(!publicEntry(entity)||!validSlug(entity.slug)||entity.type==='session')return null
  return <ShareCharacter collection={entityTypeToCollection[entity.type]} slug={entity.slug} name={entity.name}/>
}