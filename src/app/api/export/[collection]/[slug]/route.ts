import {collectionToEntityType,isAdminCollection} from '@/app/admin/_lib/entityTypes'
import {getEntityBySlug} from '@/db/queries/entities'
import {publicEntry,validSlug} from '@/lib/shareEntry'
import {entrySheet} from '@/pdf/entry'
import {missing,publicReferences,sendSheet} from '@/pdf/response'

export const runtime='nodejs'
export const dynamic='force-dynamic'

export async function GET(_request:Request,{params}:{params:Promise<{collection:string;slug:string}>}) {
  const {collection,slug}=await params
  if(!isAdminCollection(collection)||collection==='characters'||!validSlug(slug))return missing()
  const entity=await getEntityBySlug(collectionToEntityType[collection],slug,false)
  if(!entity||!publicEntry(entity))return missing()
  const refs=await publicReferences()
  return sendSheet(entrySheet(entity,collection,refs),slug,refs)
}