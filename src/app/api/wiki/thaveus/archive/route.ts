import { db } from '@/db'
import { getWikiMember } from '@/lib/wikiAuth'
import { isWikiDM } from '@/lib/wikiPermissions'
import { campaigns, consult } from '@/lib/knowledgeSearch'
import { spawn } from 'node:child_process'

export const runtime = 'nodejs'
function queryVector(text: string): Promise<string | undefined> {
  const cwd = process.env.ATRIAS_E5_ROOT
  if (!cwd) return Promise.resolve(undefined)
  return new Promise(resolve => {
    const child = spawn('python', ['-X','utf8','scripts/e5.py'], { cwd, timeout: 15000 })
    let output = ''
    child.on('error', () => resolve(undefined))
    child.stdin.on('error', () => resolve(undefined))
    child.stdout.on('data', chunk => { output += chunk })
    child.on('close', () => {
      try {
        const v = JSON.parse(output)
        resolve(v.length === 384 && v.every(Number.isFinite) ? JSON.stringify([...v,...Array(1152).fill(0)]) : undefined)
      } catch { resolve(undefined) }
    })
    child.stdin.end(JSON.stringify({ text, kind: 'query' }) + '\n')
  })
}

export async function GET(req: Request) {
  const member = await getWikiMember(req)
  const allowed = Boolean(member && await isWikiDM(member.id))
  return Response.json({ allowed }, { status: allowed ? 200 : 403, headers: { 'Cache-Control':'private, no-store' } })
}

export async function POST(req: Request) {
  const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control':'private, no-store' } })
  const member = await getWikiMember(req)
  if (!member || !(await isWikiDM(member.id))) return reply({ error:'Acesso restrito ao mestre.' },403)
  const body = await req.json().catch(() => null)
  const question = typeof body?.question === 'string' ? body.question.trim() : ''
  if (!campaigns.includes(body?.campaign) || question.length < 3 || question.length > 500)
    return reply({ error:'Confira a campanha e a pergunta.' },400)
  try {
    const vector = await queryVector(question)
    return reply(await consult(db.$client, { campaign: body.campaign, dm:true, includeWorld:body.includeWorld === "on" }, question, vector))
  } catch {
    return reply({ error:'Acervo temporariamente indisponível.' },503)
  }
}
