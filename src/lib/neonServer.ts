import { createNeonAuth } from '@neon/auth/next/server'
import { neonMode } from './neonMode'

export function neonAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL
  const secret = process.env.NEON_AUTH_COOKIE_SECRET
  if (!neonMode || !baseUrl || !secret) throw new Error('Neon Auth not configured')
  return createNeonAuth({ baseUrl, cookies: { secret } })
}

export async function neonUser() {
  const { data, error } = await neonAuth().getSession()
  if (error) throw new Error('Neon Auth unavailable')
  return data?.user ?? null
}

export function sameOrigin(req: Request) {
  return req.headers.get('origin') === new URL(req.url).origin
}
