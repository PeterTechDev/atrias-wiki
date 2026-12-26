import { db } from '@/db'
import { wikiProfiles } from '@/db/schema'
import { neonMode } from '@/lib/neonMode'
import { neonUser, sameOrigin } from '@/lib/neonServer'
import { wikiProfile } from '@/lib/neonProfiles'
import { avatars } from '@/lib/supabase'

export async function GET() {
  if (!neonMode) return new Response(null, { status: 404 })
  const user = await neonUser()
  if (!user) return Response.json(null)
  const profile = await wikiProfile(user.id)
  return Response.json({
    id: user.id, email: user.email,
    user_metadata: profile ?? { display_name: user.name, avatar: 'mage' },
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function PUT(req: Request) {
  if (!neonMode || !sameOrigin(req)) return new Response(null, { status: 403 })
  const user = await neonUser()
  if (!user) return new Response(null, { status: 401 })
  const body = await req.json().catch(() => null)
  const { first_name, last_name, display_name, avatar } = body ?? {}
  const validName = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 80
  const folder = process.env.NEXT_PUBLIC_WIKI_MEDIA_URL + '/avatars/' + user.id + '/'
  if (body?.id !== user.id || !validName(first_name) || !validName(last_name) ||
      !validName(display_name) || display_name.length > 50 || display_name.trim().length < 2 ||
      (!avatars.some(a => a.id === avatar) && !(typeof avatar === 'string' && avatar.startsWith(folder)
        && /^[0-9a-f-]{36}\.(jpeg|png|webp)$/.test(avatar.slice(folder.length))))) {
    return new Response(null, { status: 400 })
  }
  const fields = { first_name, last_name, display_name, avatar }
  await db.insert(wikiProfiles).values({ id: user.id, ...fields })
    .onConflictDoUpdate({ target: wikiProfiles.id, set: fields })
  return Response.json({ ok: true })
}
