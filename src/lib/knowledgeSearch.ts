import { rerank, type Hit, type Database } from './knowledgeJev'

export const campaigns = ['improvaveis','guilda','furias','sanguine','justicares','mundo','paragon',
  'glitterdoom','hecatombe','infamia','tumba-dos-valentes','nova-atrias','historico','escudo','referencias']
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const stop = new Set('quem qual quais onde como quando para com dos das que uma por pela pelo foi eram sobre esta sao seu sua nos aparece aconteceu historia existe'.split(' '))
function words(query: string) {
  return [...new Set(normalize(query).match(/[a-z0-9]{3,}/g) ?? [])].filter(w => !stop.has(w)).slice(0,16)
}
function properNames(question:string) {
  return new Set([...question.matchAll(/(?<!^)\b\p{Lu}\p{L}{2,}/gu)].map(m=>normalize(m[0])))
}
function comparison(question:string) {
  return /\b(compare|cruze|comparar|comparando|reunir|distinguem|contraste)\b/.test(normalize(question))
}
const filter = `metadata->>'owner'='atrias-acervo' AND metadata->>'visibility'='dm'
  AND metadata->>'campaign'=$1 AND metadata->>'kind' IN ('text','ocr')`
const columns = 'id, title, content, metadata'
export type Scope = { dm: boolean, campaign: string, includeWorld?: boolean }
export async function candidates(db: Database, scope: Scope, question: string, vector?: string, vectorOnly = false): Promise<Hit[]> {
  const terms = words(question)
  if (!scope.dm || !campaigns.includes(scope.campaign) || !terms.length || question.length > 500) return []
  const ranked: Hit[][] = []
  if (!vectorOnly) {
    const accented = question.toLowerCase().match(/[\p{L}\d]+/gu)?.filter(w => terms.includes(normalize(w))) ?? []
    const lexical = await db.query(`WITH q AS (SELECT to_tsquery('portuguese',$2) AS ts)
      SELECT ${columns}, ts_rank_cd(to_tsvector('portuguese',content),q.ts,32) AS rank
      FROM knowledge_chunks, q WHERE ${filter} AND to_tsvector('portuguese',content) @@ q.ts
      ORDER BY rank DESC, source, (metadata->>'index')::int LIMIT 30`, [scope.campaign,[...new Set([...terms,...accented])].join(' | ')])
    ranked.push(lexical.rows)
  }
  if (!vectorOnly && terms.length>1) {
    const titles=await db.query(`WITH q AS (SELECT to_tsquery('portuguese',$2) AS ts)
      SELECT ${columns} FROM knowledge_chunks, q WHERE ${filter}
      AND to_tsvector('portuguese',replace(title,'_',' ')) @@ q.ts
      ORDER BY ts_rank_cd(to_tsvector('portuguese',replace(title,'_',' ')),q.ts,32) DESC,
        source, (metadata->>'index')::int LIMIT 20`,[scope.campaign,terms.join(' | ')])
    ranked.push(titles.rows)
  }
  if (vector) {
    const semantic = await db.query(`SELECT ${columns}, 1-(embedding <=> $2::vector) AS rank
      FROM knowledge_chunks WHERE ${filter} AND metadata->>'embeddingModel'='multilingual-e5-small-761b726-v1'
      AND embedding IS NOT NULL ORDER BY embedding <=> $2::vector,source LIMIT 30`, [scope.campaign,vector])
    ranked.push(semantic.rows)
  }
  const fused = new Map<string,Hit>()
  for (const list of ranked) list.forEach((hit,i) => {
    const rank = (fused.get(hit.id)?.rank ?? 0) + 1/(20+i)
    fused.set(hit.id, { ...hit, rank })
  })
  const pool=[...fused.values()].sort((a,b) => b.rank-a.rank)
  if (vectorOnly) return pool.slice(0,8)
  // Keep the leading results and reserve places for complementary sources.
  const selected=pool.slice(0,4)
  const paths=new Set(selected.map(h=>h.metadata.path))
  const names=properNames(question)
  const covered=new Set(selected.flatMap(h=>[...tokens(h.content)]))
  const extra=pool.slice(4).map(hit=>{
    const body=tokens(hit.content)
    const title=tokens(hit.metadata.path.split('/').pop() ?? '')
    const score=terms.reduce((n,w)=>n+Number(body.has(w))*(names.has(w)&&!covered.has(w)?6:1)+3*Number(title.has(w)),0)
    return {hit,score}
  }).sort((a,b)=>b.score-a.score)
  for (const {hit,score} of extra) {
    if (selected.length>=7 || score<2) break
    if (paths.has(hit.metadata.path)) continue
    selected.push(hit)
    paths.add(hit.metadata.path)
  }
  return [...selected,...pool.filter(h=>!selected.includes(h))].slice(0,8)
}

// Require the requested kind of fact near the subject, not just a related name.
const attributes: [RegExp,RegExp][] = [
  [/\b(temperatura|celsius|fahrenheit)\b/, /[-+]?\d+(?:[.,]\d+)?\s*(?:°|graus|celsius|fahrenheit)/],
  [/\b(peso|pesava|pesa|massa em|miligramas?|quilos?)\b/, /\d+(?:[.,]\d+)?\s*(?:mg|kg|g|lb|toneladas?|libras?|oncas?|quilos?|(?:mili|quilo)?gramas?)\b/],
  [/\b(preco|custo (?:em|monetario|financeiro|unitario)|custava|quanto custa|quanto vale|quanto (?:pagou|pagaram|pagava|paga|pagam))\b/, /\d+(?:[.,]\d+)?\s*(?:po|pc|pp|pl|moedas?|ouro|prata|platina|cobre)\b|(?:preco|custa|valor|pagou)\D{0,25}\d/],
  [/\b(numero de serie|codigo de identificacao|matricula)\b/, /(?:serie|codigo|matricula)\s*(?:n[º°o.]*)?\s*[:#-]?\s*[a-z0-9-]*\d/],
  [/\b(altura|largura|profundidade|distancia|comprimento)\b(?=\s+(?:exat[ao]|em|d[ao]s?)\b)/, /\d+(?:[.,]\d+)?\s*(?:km|cm|m|metros?|pes|milhas?)\b/],
]

function requiredFacts(question:string) {
  const q = normalize(question)
  const checks = attributes.filter(([pattern])=>pattern.test(q)).map(([,test])=>test)
  if (/\bquem (?:lhe |o |a )?(?:ensinou|instruiu|treinou)\b/.test(q))
    checks.push(/\b(?:ensin(?:ou|ad[oa])|instrui[ud]|instrutor[a]?|trein(?:ou|ad[oa]|amento)|mentor[a]?)\b/)
  if (/\b(?:antecessor[a]?|predecessor[a]?|sucedeu)\b/.test(q))
    checks.push(/\b(?:antecessor[a]?|predecessor[a]?|sucedeu|substituiu|sucedid[oa] por|antes de)\b/)
  if (/\b(?:quem|que artesao|qual artesao) (?:fabricou|forjou|confeccionou)\b/.test(q))
    checks.push(/\b(?:(?:fabric|forj|confeccion)(?:ou|ad[oa])|feit[oa] por|artesa[oa]|ferreir[oa])\b/)
  const count = q.match(/\b(?:quant[oa]s|numero de|quantidade de)\s+([a-z]{3,})\b/)
  if (count && count[1] !== 'serie') {
    if (/\bpontos de vida\b/.test(q)) {
      checks.push(/\b(?:pv|pontos de vida)(?:\s*\(pv\))?\s*[:=-]?\s*\d+|\d+\s*(?:pv|pontos de vida)\b/)
      return checks
    }
    const noun = count[1].replace(/s$/,'')
    const number = String.raw`(?:\d[\d.,]*|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|cem|mil)`
    checks.push(new RegExp(String.raw`(?:\b${number}\s+${noun}s?\b|\b${noun}s?\s*[:=-]?\s*${number}\b)`))
  }
  return checks
}

function tokens(s:string) {
  const text=normalize(s)
  const result=new Set(text.match(/[a-z0-9]+/g))
  if (/le-se|pronuncia-se/.test(text)) result.add('pronuncia')
  for (const w of result) {
    if (w.length>5 && w.endsWith('s')) result.add(w.slice(0,-1))
    if (w.endsWith('res')) result.add(w.slice(0,-2))
  }
  return result
}

function supports(text:string,test:RegExp,terms:string[]) {
  for (const found of text.matchAll(new RegExp(test.source,'g'))) {
    const left=text.slice(Math.max(0,found.index!-145),found.index)
    const right=text.slice(found.index!+found[0].length,found.index!+found[0].length+110)
    const clause=left.split(/[.!?;\n]/).pop()!+' '+right.split(/[.!?;\n]/)[0]
    // A short field like "Peso: 5 kg" can follow a heading or description.
    const field=/^\s*(?:peso|preco|custo|custa|valor|temperatura|altura|numero de|numero de serie|pv|ha|era|a temperatura era de)?\s*[:=-]?\s*$/.test(left.split(/[.!?;\n]/).pop()!)
    const nearby=tokens(field ? left+' '+right.split(/[.!?;\n]/)[0] : clause)
    const subjects=terms.filter(w=>!found[0].includes(w) &&
      !/^(peso|preco|custo|quantos|quantas|temperatura|numero|exato|exata|serie|tem|era|valor|quanto|custa|altura|metros|base|ate|desde|moedas|ouro|prata|pagaram|pessoalmente|durante|artesao|completo|imediato|nome|ele|ela|antes|depois|tecnica|militar)$/.test(w))
    if (subjects.filter(w=>nearby.has(w)).length>=Math.min(2,Math.max(1,subjects.length))) return true
  }
  return false
}

function context(content:string, start:number, end:number) {
  let left=Math.max(0,start-400)
  let right=Math.min(content.length,end+400)
  // Do not split a word or a UTF-16 surrogate at the edge of a citation.
  if (left>0 && !/\s/.test(content[left-1])) {
    const gap=content.slice(left,start).search(/\s/)
    left=gap<0 ? start : left+gap
  }
  if (right<content.length && !/\s/.test(content[right])) {
    const gap=content.slice(end,right).match(/\s\S*$/)
    right=end+(gap?.index ?? 0)
  }
  return content.slice(left,right).trim()
}

// Independent questions may ask for different facts in different sources.
export function evidence(hits: Hit[], question: string) {
  const parts=question.split(/\s+e\s+(?=quem\b)/i)
  if (parts.length===2 && /^quem\b/i.test(question.trim())) {
    const [first,second]=parts.map(q=>passages(hits,q))
    const refs=[first[0],second[0],...first.slice(1),...second.slice(1)].filter(Boolean)
    return refs.filter((r,i)=>refs.findIndex(v=>v.focus===r.focus)===i).slice(0,3)
  }
  return passages(hits,question)
}

function passages(hits:Hit[],question:string) {
  const terms = words(question)
  if (!terms.length) return []
  const checks = requiredFacts(question)
  const multi=comparison(question) || / e (?:quem|qual) /i.test(question)
  const names=properNames(question)
  const filler=/^(ele|ela|eles|elas|depois|antes|durante|fazer|fica|duas|dois|entre|tipo|grupo|apenas|seus|suas|pelos|cada|outra|outro|pode|entao|isso|era|aos|ate|nao|nas|sem|primeiro|ultima|ultimo|apos|primeira|mais|tem|esse|essa|aquela|aquele)$/
  const bodies=hits.map(h=>tokens(h.content))
  const weights=new Map(terms.map(w=>[w,filler.test(w)?0.25:(names.has(w)?1.7:1)+Math.log((1+hits.length)/(1+bodies.filter(b=>b.has(w)).length))]))
  const weight=(words:string[])=>words.reduce((sum,w)=>sum+weights.get(w)!,0)
  const options=hits.flatMap((hit,index) => {
    const title=tokens(hit.metadata.path.split('/').pop() ?? '')
    const named=terms.filter(w=>title.has(w))
    const options = []
    for (const match of hit.content.matchAll(/[^\n]+?(?:[.!?](?=\s)|(?=\n|$))/gu)) {
      const sentence=match[0].trim()
      if (!sentence) continue
      const offset=match.index!+match[0].indexOf(sentence)
      // Also handle long paragraphs with no punctuation.
      for(let i=0;i<sentence.length;i+=600) {
        const focus=sentence.slice(i,i+600).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'')
        const start=offset+sentence.indexOf(focus,i)
        const excerpt=context(hit.content,start,start+focus.length)
        const text=normalize(excerpt)
        // A measurement in an unrelated paragraph is not evidence for this subject.
        if (!checks.every(test=>supports(text,test,terms) ||
          (/^quem\b/i.test(question) && named.some(w=>names.has(w)) && test.test(normalize(focus)) && !/\d/.test(normalize(focus).match(test)?.[0] ?? '')))) continue
        const local=tokens(text)
        const core=tokens(focus)
        const direct=terms.filter(w=>core.has(w))
        const matched=terms.filter(w=>local.has(w))
        const coverage=terms.filter(w=>local.has(w)||title.has(w))
        if (coverage.length<Math.min(terms.length,2) || !matched.length) continue
        if (!checks.length && !direct.length) continue
        if (!checks.length && !multi && direct.length<2 && matched.length<3 && !named.length && terms.length>1) continue
        const classic=matched.length+2*direct.length
        const salient=matched.filter(w=>names.has(w))
        const bonus=multi ? 3*weight(salient)+weight(named)+6/(1+index)+(start<300?2:0) : 0
        const score=weight(matched)+weight(direct)*1.5+weight(named)*1.3+4/(1+index)+bonus
        options.push({score,classic,index,coverage,ref:{excerpt,focus,document:hit.metadata.path,
          chunk:hit.metadata.index+1,ocr:hit.metadata.kind==='ocr'}})
      }
    }
    return options
  })
  const chosen:typeof options=[]
  const covered=new Set<string>()
  while(chosen.length<3) {
    let best, max=-Infinity
    for (const item of options) {
      if (chosen.some(c=>c.ref.focus===item.ref.focus ||
        (c.ref.document===item.ref.document && c.ref.chunk===item.ref.chunk &&
          (c.ref.excerpt.includes(item.ref.focus)||item.ref.excerpt.includes(c.ref.focus))))) continue
      const repeat=chosen.some(c=>c.ref.document===item.ref.document)
      const fresh=weight(item.coverage.filter(w=>!covered.has(w)))
      const score=!multi && chosen.length===1
        ? item.classic+6/(1+item.index)
        : item.score+(multi?2:0.4)*fresh-(repeat&&multi?8:0)
      if (score>max) { best=item; max=score }
    }
    if (!best) break
    chosen.push(best)
    best.coverage.forEach(w=>covered.add(w))
  }
  return chosen.map(c=>c.ref)
}

export async function consult(db: Database, scope: Scope, question: string, vector?: string) {
  // Each collection keeps its own ranking and evidence checks. Never blend two campaigns.
  if (scope.dm && scope.includeWorld && campaigns.includes(scope.campaign) && scope.campaign !== 'mundo') {
    const [primary, world] = await Promise.all([scope.campaign, 'mundo'].map(campaign =>
      consultOne(db, { dm:true, campaign }, question, vector)))
    const sources = [...primary.sources, ...world.sources]
    const links = [...new Map([...primary.links,...world.links].map(link => [link.slug,link])).values()]
    const review = [...primary.review, ...world.review.map(note => 'Mundo de Átrias · ' + note.replace(/fontes (\d+) e (\d+)/g,
      (_, a, b) => 'fontes '+(Number(a)+primary.sources.length)+' e '+(Number(b)+primary.sources.length)))]
    if (sources.length && (!primary.sources.length || !world.sources.length))
      review.push(!primary.sources.length ? 'Só encontrei evidência em Mundo de Átrias.' : 'Não encontrei evidência adicional em Mundo de Átrias.')
    const modes = [primary.mode, world.mode]
    const mode = modes.includes('fallback') ? 'fallback' : modes.includes('jev') ? 'jev' : 'local'
    return { sources, links, review, mode, reply:primary.sources.length ? primary.reply : world.reply }
  }
  return consultOne(db, scope, question, vector)
}

async function consultOne(db: Database, scope: Scope, question: string, vector?: string) {
  const hits = await candidates(db, scope, question, vector)
  const ranking = await rerank(db, hits, question, 'dm:'+scope.campaign)
  const sources = evidence(ranking.hits, question).map(source => ({
    ...source,
    campaign: hits.find(h => h.metadata.path === source.document && h.metadata.index + 1 === source.chunk)?.metadata.campaign
  }))
  const links: {name:string,slug:string}[] = []
  const review: string[] = []
  if (sources.length && (comparison(question)||/^quem\b.* e quem\b/i.test(question))) {
    review.push(new Set(sources.map(s=>s.document)).size<2
      ? 'Encontrei apenas um documento. O cruzamento ficou incompleto.'
      : 'Confira cada parte da pergunta nas fontes. A busca não confirma a relação entre elas.')
  }
  if (sources.length) {
    const { rows } = await db.query(`SELECT name,slug FROM entities WHERE archived_at IS NULL
      AND status='published' AND is_spoiler IS NOT TRUE AND length(name)>3
      AND strpos(lower($1),lower(name))>0 ORDER BY length(name) DESC LIMIT 6`,
      [sources.map(s => s.excerpt).join('\n')])
    links.push(...rows)
    for (const [i,a] of sources.entries()) {
      for (const [j,b] of sources.entries()) {
        if (i >= j) continue
        const facts = (s:string) => normalize(s).replace(/\bnao\s+/g,'').replace(/\d+/g,'#').trim()
        if (facts(a.focus) === facts(b.focus) && normalize(a.focus) !== normalize(b.focus))
          review.push('Conferir números ou negação nas fontes ' + (i+1) + ' e ' + (j+1))
      }
    }
  }
  return { reply: sources.length ? 'Encontrei estes registros nos arquivos do mestre.' :
    'Não encontrei evidência suficiente nesta campanha.', sources, links, review, mode: ranking.mode }
}
