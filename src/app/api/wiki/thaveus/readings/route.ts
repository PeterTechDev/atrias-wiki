import { z } from 'zod'
import { getWikiMember } from '@/lib/wikiAuth'
import { recordings, replay, audioPart } from '@/db/queries/thaveusAudio'

export async function GET(req: Request) {
  const member = await getWikiMember(req)
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' }
  const fail = (status: number) => new Response(null, { status, headers })
  if (!member) return fail(401)
  const params = new URL(req.url).searchParams
  const query = z
    .object({
      id: z.string().uuid().optional(),
      chapter: z.string().uuid().optional(),
      offset: z.coerce.number().int().min(0).max(1000000).default(0),
      part: z.coerce.number().int().min(0).max(32).optional(),
    })
    .safeParse(Object.fromEntries(params))
  if (!query.success) return fail(400)
  const { id, chapter, offset, part } = query.data
  if (!id) return Response.json(await recordings(member.id, chapter || null, offset), { headers })
  if (part === undefined) {
    const reading = await replay(member.id, id)
    return reading ? Response.json(reading, { headers }) : fail(404)
  }
  const bytes = await audioPart(member.id, id, part)
  return bytes
    ? new Response(new Uint8Array(bytes), { headers: { ...headers, 'Content-Type': 'audio/mpeg' } })
    : fail(404)
}
