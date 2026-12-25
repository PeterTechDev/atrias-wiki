import { neonAuth } from '@/lib/neonServer'
import { neonMode } from '@/lib/neonMode'

type Context = { params: Promise<{ path: string[] }> }

export async function GET(req: Request, ctx: Context) {
  if (!neonMode) return new Response(null, { status: 404 })
  return neonAuth().handler().GET(req, ctx)
}

export async function POST(req: Request, ctx: Context) {
  if (!neonMode) return new Response(null, { status: 404 })
  return neonAuth().handler().POST(req, ctx)
}
