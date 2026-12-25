import { createHash } from 'node:crypto'
import type { Client, Pool } from 'pg'

export type Database = Pick<Client | Pool, 'query'>
export type Hit = {
  id: string
  title: string
  content: string
  metadata: { path: string, index: number, campaign: string, chunkHash: string, kind: string,
    enrichments?: { jev?: { key: string, narrative: number } } }
  rank: number
}
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const model = 'jev-1.16.0'
const version = 1
const probabilities = new Map<string, number>()
export const jevReady = () => Boolean(process.env.TYPESAFE_API_KEY?.trim() && (process.env.ATRIAS_JEV_ENABLED?.trim() === '1' || (process.env.ATRIAS_JEV_ENABLED?.trim() === undefined && process.env.ATRIAS_JEV_ZDR === 'confirmed')))
const noul = (instructions: string) => ({ type: 'noul', instructions })

export async function rerank(db: Database, hits: Hit[], query: string, scope: string, send = fetch) {
  const unchanged = { hits, mode: 'local', tokens: 0 }
  if (!jevReady() || !hits.length) return unchanged
  let tokens = 0
  const abort = AbortSignal.timeout(6500)
  try {
    const scores = await Promise.all(hits.slice(0, 8).map(async hit => {
      const key = digest(JSON.stringify([model, version, hit.metadata.chunkHash]))
      const cacheKey = digest(JSON.stringify([scope, query, key]))
      const cached = probabilities.get(cacheKey)
      if (cached !== undefined) return { hit, score: cached }
      const classify = hit.metadata.enrichments?.jev?.key !== key
      const response = await send('https://api.typesafe.ai/v1/systemone', {
        method: 'POST', cache:'no-store', redirect: 'error', signal: abort,
        headers: { Authorization: 'Bearer ' + process.env.TYPESAFE_API_KEY?.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, state: hit.content, questions: {
          relevant: noul('O trecho contém evidência direta para responder à pergunta ' + JSON.stringify(query) + '?'),
          ...(classify ? { narrative: noul('O trecho narra acontecimentos de uma sessão já realizada?') } : {}),
        } }),
      })
      if (!response.ok) throw Error('Jev indisponível')
      const result = await response.json()
      tokens += Number(result.usage?.input_tokens ?? 0)
      const score = result.answers?.relevant?.noul
      const narrative = result.answers?.narrative?.noul
      for (const value of classify ? [score, narrative] : [score])
        if (!Number.isFinite(value) || value < 0 || value > 1) throw Error('Resposta inválida')
      if (classify) await db.query(`UPDATE knowledge_chunks SET metadata=jsonb_set(metadata,
        '{enrichments,jev}', $1::jsonb) WHERE id=$2 AND metadata->>'chunkHash'=$3
        AND metadata->>'owner'='atrias-acervo' AND metadata->>'campaign'=$4`,
        [JSON.stringify({ key, model, version, narrative }), hit.id, hit.metadata.chunkHash, hit.metadata.campaign])
      if (probabilities.size >= 1024) probabilities.delete(probabilities.keys().next().value!)
      probabilities.set(cacheKey, score)
      return { hit, score }
    }))
    return { hits: scores.sort((a,b) => b.score-a.score).map(s => s.hit), mode: 'jev', tokens }
  } catch {
    return { ...unchanged, mode: 'fallback', tokens }
  }
}
