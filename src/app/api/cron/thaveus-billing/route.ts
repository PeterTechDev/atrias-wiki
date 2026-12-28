import { OAuth2Client } from 'google-auth-library'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { vertexToken } from '@/lib/thaveusProviders'
import { billingQuery, parseHour } from '@/lib/thaveusExport'
import type { Hour } from '@/lib/thaveusBilling'

export const maxDuration = 60
const verifier = new OAuth2Client()
const audience = 'https://atrias.petersouza.dev/api/cron/thaveus-billing'

async function read(project: string) {
  const base = 'https://bigquery.googleapis.com/bigquery/v2/projects/' + encodeURIComponent(project)
  const token = await vertexToken()
  async function request(path: string, body?: object) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw Error('BigQuery ' + response.status)
    return response.json()
  }
  const list = await request('/datasets/thaveus_billing/tables')
  const tables = (list.tables ?? [])
    .map((t: { tableReference: { tableId: string } }) => t.tableReference.tableId)
    .filter((t: string) => t.startsWith('gcp_billing_export_v1_'))
  if (tables.length > 1 || list.nextPageToken) throw Error('ambiguous source')
  const query = tables.length ? billingQuery(project, tables[0]) : 'SELECT 1'
  let page = await request('/queries', {
    query,
    location: 'US',
    useLegacySql: false,
    maximumBytesBilled: '104857600',
    timeoutMs: 10000,
  })
  const hours: Hour[] = []
  const total = Number(page.totalRows)
  for (;;) {
    if (!page.jobComplete || page.errors?.length) throw Error('incomplete query')
    if (!tables.length) return hours
    for (const row of page.rows ?? []) hours.push(parseHour(row.f.map((cell: { v: string }) => cell.v)))
    if (!page.pageToken) break
    page = await request(
      '/queries/' +
        encodeURIComponent(page.jobReference.jobId) +
        '?location=US&pageToken=' +
        encodeURIComponent(page.pageToken),
    )
  }
  if (hours.length !== total) throw Error('partial result')
  return hours
}

export async function POST(req: Request) {
  const project = process.env.THAVEUS_VERTEX_PROJECT?.trim()
  const bearer = req.headers.get('authorization')
  if (!project || !bearer?.startsWith('Bearer ')) return new Response(null, { status: 401 })
  const ticket = await verifier.verifyIdToken({ idToken: bearer.slice(7), audience }).catch(() => null)
  const payload = ticket?.getPayload()
  if (!payload?.email_verified || payload.email !== 'thaveus-sync@' + project + '.iam.gserviceaccount.com')
    return new Response(null, { status: 403 })
  const at = new Date().toISOString()
  try {
    const hours = await read(project)
    const state = hours.length ? 'ready' : 'waiting'
    await db.execute(sql`update thaveus_private.cloud_sync set attempted_at=${at}::timestamptz,state=${state},
    synced_at=case when ${!!hours.length} then now() else synced_at end,
    hours=case when ${!!hours.length} then ${JSON.stringify(hours)}::jsonb else hours end
    where singleton and attempted_at<=${at}::timestamptz`)
    return Response.json({ state, hours: hours.length })
  } catch (error) {
    console.error(
      'Thaveus billing sync',
      error instanceof Error && /^BigQuery [0-9]+$/.test(error.message) ? error.message : 'failed',
    )
    await db.execute(
      sql`update thaveus_private.cloud_sync set attempted_at=${at}::timestamptz,state='error' where singleton and attempted_at<=${at}::timestamptz`,
    )
    return new Response(null, { status: 503 })
  }
}
