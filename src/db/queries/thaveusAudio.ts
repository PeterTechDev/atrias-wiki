import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { passages } from '@/lib/thaveusReadings'

export const readingSchema = z.object({
  reportId: z.string().uuid(),
  kind: z.enum(['original', 'reply', 'story']),
  original: z.string().trim().min(1).max(24000),
  title: z.string().trim().max(120),
  text: z.string().trim().min(1).max(24000),
})
type Reading = z.infer<typeof readingSchema>

export function clipKey(text: string) {
  return createHash('sha256')
    .update(JSON.stringify(['eleven_multilingual_v2', process.env.ELEVENLABS_VOICE_ID, text.trim()]))
    .digest('hex')
}

export async function voiceClip(
  owner: string,
  text: string,
  generate: (part: string) => Promise<string | null>,
) {
  const key = clipKey(text)
  return db.transaction(async (tx) => {
    // Concurrent tabs must not both purchase the same passage.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${owner + key},0))`)
    const found = await tx.execute<{ mp3: Buffer }>(
      sql`select mp3 from thaveus_private.clips where owner_id=${owner} and key=${key}`,
    )
    if (found.rows[0]) return 'data:audio/mpeg;base64,' + found.rows[0].mp3.toString('base64')
    const src = await generate(text.trim())
    if (!src) return null
    const bytes = Buffer.from(src.split(',')[1], 'base64')
    if (!bytes.length) throw Error('Áudio vazio')
    await tx.execute(
      sql`insert into thaveus_private.clips(owner_id,key,mp3) values(${owner},${key},${bytes})`,
    )
    return src
  })
}

export async function saveReading(owner: string, r: Reading) {
  const keys = passages(r.text).map(clipKey)
  const parts = sql`array[${sql.join(
    keys.map((k) => sql`${k}`),
    sql`, `,
  )}]::text[]`
  const result = await db.execute(sql`
    insert into thaveus_private.readings(owner_id,report_id,kind,title,original,transcript,parts,fingerprint)
    select ${owner}::uuid,${r.reportId}::uuid,${r.kind},${r.title || r.original.slice(0, 80)},${r.original},${r.text},${parts},${clipKey(r.text)}
    where not exists (select 1 from unnest(${parts}) as desired(k) where not exists
      (select 1 from thaveus_private.clips where owner_id=${owner} and key=desired.k))
    on conflict(owner_id,report_id,kind,fingerprint) do update set title=excluded.title
    returning id`)
  if (!result.rows.length) throw Error('Leitura incompleta')
}

export async function recordings(owner: string, chapter: string | null, offset: number) {
  return (
    await db.execute(sql`
    select id, title, kind, created_at as "createdAt", left(transcript,120) as excerpt
    from thaveus_private.readings where owner_id=${owner}
    ${chapter ? sql`and chapter_id=${chapter}` : sql``}
    order by created_at desc,id limit 11 offset ${offset}`)
  ).rows
}

export async function replay(owner: string, id: string) {
  const row = (
    await db.execute<{ parts: string[]; original: string; transcript: string }>(sql`
   select parts, original,transcript from thaveus_private.readings where owner_id=${owner} and id=${id}`)
  ).rows[0]
  if (!row) return null
  return { original: row.original, text: row.transcript, count: row.parts.length }
}

export async function audioPart(owner: string, id: string, part: number) {
  const result = await db.execute<{ mp3: Buffer }>(sql`
    select c.mp3 from thaveus_private.readings r join thaveus_private.clips c
    on c.owner_id=r.owner_id and c.key=r.parts[${part + 1}::int]
    where r.owner_id=${owner} and r.id=${id}`)
  return result.rows[0]?.mp3
}
