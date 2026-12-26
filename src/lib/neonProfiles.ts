import { db } from '@/db'
import { wikiProfiles } from '@/db/schema'
import { eq } from 'drizzle-orm'

export async function wikiProfile(id: string) {
  const [profile] = await db.select().from(wikiProfiles).where(eq(wikiProfiles.id, id))
  return profile ?? null
}
