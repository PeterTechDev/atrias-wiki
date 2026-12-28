import { db } from '@/db'
import { isWikiDM } from '@/lib/wikiPermissions'
import { isWikiAdmin } from '@/lib/wikiAdmin'
import { classifyWikiMember } from '@/lib/wikiAuth'
import {
  feedbackAccess,
  codexFeedbackPrincipal,
  canReplyDirectly,
  type FeedbackPrincipal,
} from '@/lib/feedbackAccess'
import { createHmac, timingSafeEqual } from 'node:crypto'
import sharp from 'sharp'
import { parseBuffer } from 'music-metadata'
import type { PoolClient } from 'pg'

function fail(status = 400): never {
  throw new Response(null, { status })
}
function secret(a: string | null, b?: string) {
  return (
    !!a &&
    !!b &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  )
}
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const slot = /^(capture|audio|image[1-5])$/
function str(v: unknown, max = 5000) {
  if (typeof v !== 'string' || v.length > max || v.includes('\0')) fail()
  return v
}
function digest(v: string) {
  return createHmac(
    'sha256',
    process.env.FEEDBACK_SECRET || process.env.DATABASE_URL || fail(503),
  )
    .update(v)
    .digest('hex')
}
async function identity(
  req: Request,
  admin: boolean,
): Promise<FeedbackPrincipal> {
  if (admin && !isWikiAdmin(req)) fail(403)
  if (
    !admin &&
    secret(req.headers.get('x-feedback-key'), process.env.FEEDBACK_CODEX_KEY)
  )
    return codexFeedbackPrincipal(req.method)
  const result = await classifyWikiMember(req)
  if (result.state === 'unavailable') fail(503)
  const expected = req.headers.get('X-Feedback-Account')
  if (expected && result.state === 'member' && expected !== result.user.id)
    fail(401)
  if (result.state === 'absent') {
    if (expected && expected !== 'visitor') fail(401)
    return admin ? { role: 'admin', dm: false } : { role: 'visitor' }
  }
  const userId = result.user.id,
    dm = await isWikiDM(userId)
  return admin ? { role: 'admin', dm } : { role: 'member', userId, dm }
}
async function attach(
  c: PoolClient,
  id: string,
  attempt: string,
  key: string,
  files: Record<string, number>,
) {
  for (const [name, count] of Object.entries(files)) {
    if (!slot.test(name) || !Number.isInteger(count) || count < 1 || count > 5)
      fail()
    const { rows } = await c.query(
      'select payload,part from wiki_feedback.parts where attempt=$1 and owner_key=$2 and slot=$3 order by part',
      [attempt, key, name],
    )
    if (rows.length !== count || rows.some((r, i) => r.part !== i)) fail()
    let buf: Buffer = Buffer.concat(rows.map((r) => r.payload)),
      mime = 'image/webp',
      duration = null
    try {
      if (name === 'audio') {
        mime =
          buf.toString('ascii', 4, 8) === 'ftyp'
            ? 'audio/mp4'
            : buf.toString('ascii', 0, 4) === 'OggS'
              ? 'audio/ogg'
              : 'audio/webm'
        const meta = await parseBuffer(
          buf,
          { mimeType: mime },
          { duration: true },
        )
        duration = Math.ceil((meta.format.duration || 0) * 1000)
        if (
          !duration ||
          duration > 180000 ||
          !meta.format.sampleRate ||
          !['Ogg', 'WebM', 'Matroska', 'MP4', 'M4A', 'isom', 'mp42'].some((x) =>
            meta.format.container?.toLowerCase().includes(x.toLowerCase()),
          )
        )
          fail()
      } else {
        if (
          !['png', 'webp', 'jpeg'].includes(
            (await sharp(buf).metadata()).format || '',
          )
        )
          fail()
        buf = await sharp(buf, { limitInputPixels: 24000000 })
          .rotate()
          .webp({ quality: 88 })
          .toBuffer()
      }
    } catch {
      fail(422)
    }
    await c.query(
      'insert into wiki_feedback.files(report_id,slot,mime,payload,bytes,duration_ms) values($1,$2,$3,$4,$5,$6)',
      [id, name, mime, buf, buf.length, duration],
    )
  }
  await c.query(
    'delete from wiki_feedback.parts where attempt=$1 and owner_key=$2',
    [attempt, key],
  )
}
export async function handle(req: Request, admin = false) {
  const url = new URL(req.url),
    p = url.searchParams
  if (
    req.method !== 'GET' &&
    req.headers.get('origin') &&
    req.headers.get('origin') !==
      new URL(req.url).protocol + '//' + req.headers.get('host')
  )
    return new Response(null, { status: 403 })
  if (req.method === 'GET' && url.pathname.endsWith('/maintenance')) {
    if (
      !secret(
        req.headers.get('authorization'),
        process.env.CRON_SECRET
          ? 'Bearer ' + process.env.CRON_SECRET
          : undefined,
      )
    )
      return new Response(null, { status: 403 })
    await db.$client.query('select wiki_feedback.expire_data()')
    return Response.json(true)
  }
  const auth = await identity(req, admin).catch((error) =>
    error instanceof Response ? error : new Response(null, { status: 503 }),
  )
  if (auth instanceof Response) return auth
  const c = await db.$client.connect()
  try {
    const actor = auth,
      staff = actor.role === 'admin' || actor.role === 'codex'
    const uid = actor.role === 'member' ? actor.userId : null
    const ip = process.env.VERCEL
      ? req.headers.get('x-vercel-forwarded-for') ||
        req.headers.get('x-forwarded-for')
      : process.env.FEEDBACK_TRUST_PROXY === '1'
        ? req.headers.get('x-real-ip')
        : null
    const origin = digest(ip || 'local'),
      key = digest(uid || origin)
    const q = (s: string, a: unknown[] = []) =>
      c.query(s, a).then((r) => r.rows)
    await q('begin')
    await q('set local search_path=wiki_feedback,pg_catalog')
    const done = async (data: unknown) => {
      await q('commit')
      return Response.json(data, {
        headers: { 'Cache-Control': 'private,no-store' },
      })
    }
    if (req.method === 'PUT') {
      const attempt = p.get('attempt'),
        name = p.get('slot'),
        part = Number(p.get('part'))
      if (
        !attempt ||
        !uuid.test(attempt) ||
        !name ||
        !slot.test(name) ||
        !Number.isInteger(part) ||
        part < 0 ||
        part > 4 ||
        Number(req.headers.get('content-length') || Infinity) > 2000000
      )
        fail()
      await q('select pg_advisory_xact_lock(hashtextextended($1,77))', [key])
      await q('select expire_data()')
      if (
        Number(
          (await q('select count(*) n from parts where owner_key=$1', [key]))[0]
            .n,
        ) >= 350
      )
        fail(429)
      await q(
        'insert into parts(attempt,slot,part,owner_key,payload) values($1,$2,$3,$4,$5) on conflict(attempt,slot,part) do update set payload=excluded.payload where parts.owner_key=excluded.owner_key',
        [attempt, name, part, key, Buffer.from(await req.arrayBuffer())],
      )
      return await done(true)
    }
    if (
      req.method !== 'GET' &&
      (!req.headers.get('content-type')?.startsWith('application/json') ||
        Number(req.headers.get('content-length') || Infinity) > 120000)
    )
      fail()
    const b = req.method === 'GET' ? {} : await req.json()
    if (req.method === 'POST') {
      if (b.member && !uid) fail(401)
      if (
        !uuid.test(b.attempt) ||
        !['feedback', 'bug'].includes(b.kind) ||
        !/^\/(?!\/)[\w/%.~-]*$/.test(str(b.path, 600))
      )
        fail()
      await q('select pg_advisory_xact_lock(hashtextextended($1,8))', [
        b.attempt,
      ])
      const [prev] = await q(
        'select protocol from reports where attempt=$1 and origin_key=$2',
        [b.attempt, key],
      )
      if (prev) return await done(prev)
      await q('select expire_data()')
      await q('select reserve_submission($1)', [origin])
      const restricted =
        admin ||
        (actor.role === 'member' && actor.dm) ||
        /^\/admin(\/|$)/.test(b.path)
      const [r] = await q(
        `insert into reports(attempt,origin_key,author,kind,message,transcription,page_path,page_title,passage,anchor,dm_only)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id,protocol`,
        [
          b.attempt,
          key,
          uid,
          b.kind,
          str(b.message),
          str(b.transcript || ''),
          b.path,
          str(b.title, 300),
          str(b.passage || '', 2000) || null,
          b.anchor || null,
          restricted,
        ],
      )
      await attach(c, r.id, b.attempt, key, b.files || {})
      const ctx: Record<string, string> = {}
      for (const k of [
        'viewport',
        'screen',
        'ratio',
        'browser',
        'scroll',
        'orientation',
        'version',
        'section',
        'tab',
        'modal',
        'filters',
        'entity',
        ...(b.kind === 'bug' ? ['dom'] : []),
      ])
        if (b.context?.[k])
          ctx[k] = str(b.context[k], k === 'dom' ? 18000 : 500)
      ctx.release = process.env.VERCEL_GIT_COMMIT_SHA || 'local'
      ctx.environment = process.env.VERCEL_ENV || process.env.NODE_ENV
      await q(
        'insert into diagnostics(report_id,context,interactions) values($1,$2,$3)',
        [r.id, ctx, JSON.stringify(b.kind === 'bug' ? b.events || [] : [])],
      )
      return await done({ protocol: r.protocol })
    }
    if (!staff && !uid) fail(401)
    const where = '($1::boolean or author=$2) and (not dm_only or $3::boolean)'
    const args = [staff, uid, actor.role !== 'visitor' && actor.dm]
    const id = p.get('id')
    if (!id) {
      if (req.method !== 'GET') fail()
      return await done(
        await q(
          `select id,protocol,created_at,kind,page_title,page_path,status,coalesce(nullif(message,''),transcription) summary,
 exists(select from events where report_id=r.id and kind='reply' and visible_to_author and created_at>coalesce(read_at,'epoch')) unread,
 array(select slot from files where report_id=r.id) media
 ${staff ? ",category,priority,author,(select context->>'browser' from diagnostics where report_id=r.id and expires_at>now()) browser" : ''}
 from reports r where ${where} order by created_at desc`,
          args,
        ),
      )
    }
    if (!uuid.test(id)) fail()
    const [r] = await q(
      'select * from reports where ' + where + ' and id=$4 for update',
      [...args, id],
    )
    if (
      !r ||
      feedbackAccess(actor, { author: r.author, dmOnly: r.dm_only }) === 'none'
    )
      fail(404)
    if (actor.role === 'codex' && req.method === 'GET')
      await q(
        "insert into events(report_id,actor,kind,body) values($1,'codex','read',$2)",
        [id, p.has('file') ? 'Anexo' : 'Consulta'],
      )
    if (req.method === 'PATCH') {
      if (!staff) {
        if (b.action !== 'read') fail(403)
        await q('update reports set read_at=now() where id=$1', [id])
        return await done(true)
      }
      const log = (kind: string, body: string, visible = false) =>
        q(
          'insert into events(report_id,actor,kind,body,visible_to_author) values($1,$2,$3,$4,$5)',
          [id, actor.role, kind, body, visible],
        )
      const body = str(b.body || '').trim()
      if (b.action === 'manage') {
        const [dup] = b.duplicate
          ? await q(
              'select id from reports where protocol=$1 and (not dm_only or $2)',
              [b.duplicate, args[2]],
            )
          : []
        await q(
          'update reports set status=$2,priority=$3,category=$4,duplicate_of=$5 where id=$1',
          [id, b.status, b.priority, str(b.category, 80), dup?.id || null],
        )
        if (b.status !== r.status) await log('status', b.status, true)
        await log(
          'classification',
          [b.priority, b.category, b.duplicate].join(' '),
        )
      } else if (!body) fail()
      else if (['note', 'commit', 'draft'].includes(b.action))
        await log(b.action, body)
      else if (b.action === 'reply' && r.author) {
        if (!canReplyDirectly(actor, { author: r.author, dmOnly: r.dm_only })) {
          if (actor.role !== 'codex') fail(403)
          const [ok] = await q(
            "select id from events where report_id=$1 and kind='approval' and body=$2 and id=$3 and id=(select max(id) from events where report_id=$1 and kind<>'read')",
            [id, body, b.approval],
          )
          if (!ok) fail(403)
        }
        await log('reply', body, true)
      } else if (b.action === 'approval' && admin && r.author)
        await log('approval', body)
      else fail(403)
      return await done(true)
    }
    if (p.has('file')) {
      const [f] = await q(
        'select mime,payload from files where report_id=$1 and slot=$2',
        [id, p.get('file')],
      )
      if (!f) fail(404)
      await q('commit')
      return new Response(new Blob([f.payload]).stream(), {
        headers: {
          'Content-Type': f.mime,
          'Cache-Control': 'private,no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }
    const files = await q('select slot,mime from files where report_id=$1', [
      id,
    ])
    const events = await q(
      'select id,kind,body,created_at' +
        (staff ? ',actor' : '') +
        ' from events where report_id=$1 and ($2 or visible_to_author) order by id',
      [id, staff],
    )
    const [diagnostic] = staff
      ? await q(
          'select context,interactions from diagnostics where report_id=$1 and expires_at>now()',
          [id],
        )
      : []
    const {
      protocol,
      kind,
      message,
      transcription,
      page_path,
      page_title,
      status,
      created_at,
    } = r
    return await done({
      protocol,
      kind,
      message,
      transcription,
      page_path,
      page_title,
      status,
      created_at,
      files,
      events,
      ...(staff
        ? {
            author: r.author,
            category: r.category,
            priority: r.priority,
            passage: r.passage,
            anchor: r.anchor,
            diagnostic,
          }
        : {}),
    })
  } catch (e) {
    await c.query('rollback')
    if (e instanceof Response) return e
    const code = (e as { code?: string }).code || ''
    return new Response(null, {
      status: code === 'P0429' ? 429 : /^(22|23)/.test(code) ? 400 : 500,
    })
  } finally {
    c.release()
  }
}
