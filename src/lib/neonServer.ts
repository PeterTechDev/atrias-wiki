import { betterAuth } from 'better-auth'
import { headers } from 'next/headers'
import { db } from '@/db'
import { wikiAccountOptions } from './wikiAccountOptions'

function createWikiAuth() {
  const secret = process.env.BETTER_AUTH_SECRET
  const baseURL = process.env.BETTER_AUTH_URL
  if (!secret || !baseURL) throw new Error('Wiki authentication not configured')
  return betterAuth({ ...wikiAccountOptions, database: db.$client, secret, baseURL,
    // Both public Wiki domains serve the same application. Keep preview hosts isolated.
    trustedOrigins: baseURL.replace(/\/$/, '') === 'https://atrias.petersouza.dev'
      ? ['https://atrias-wiki.vercel.app']
      : [],
  })
}

let instance: ReturnType<typeof createWikiAuth> | undefined

export function neonAuth() {
  return instance ??= createWikiAuth()
}

export async function neonUser() {
  const session = await neonAuth().api.getSession({ headers: await headers() })
  return session?.user ?? null
}

export function sameOrigin(req: Request) {
  return req.headers.get('origin') === new URL(req.url).origin
}
