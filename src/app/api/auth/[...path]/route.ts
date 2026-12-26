import { neonAuth } from '@/lib/neonServer'
import { neonMode } from '@/lib/neonMode'

// Serve only the endpoints used by this wiki.
export async function GET(req: Request) {
  if (!neonMode || new URL(req.url).pathname !== '/api/auth/get-session') {
    return new Response(null, { status: 404 })
  }
  return neonAuth().handler(req)
}

export async function POST(req: Request) {
  const path = new URL(req.url).pathname
  if (!neonMode || !['/api/auth/sign-in/email', '/api/auth/sign-up/email', '/api/auth/sign-out', '/api/auth/change-password'].includes(path)) {
    return new Response(null, { status: 404 })
  }
  return neonAuth().handler(req)
}
