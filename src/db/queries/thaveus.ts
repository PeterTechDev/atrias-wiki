import { ruleSections } from '@/lib/gameRules'
import { getWikiSections } from '@/lib/wikiSections'
import { and, eq, inArray, isNull, max, sql } from 'drizzle-orm'
import { db } from '@/db'
import { campaigns, entities, ingestionJobs, sessionLogs } from '@/db/schema'
import { entityVisibility } from '@/lib/wikiPermissions'

import { validateEntityInput } from './entities'
import { kinds, pageUrl, publishSchema, slugify, type Entry, type Result } from '@/lib/thaveus'

export class Conflict extends Error {}
const visible = and(
  isNull(entities.archivedAt),
  entityVisibility(),
  eq(entities.status, 'published'),
  inArray(entities.type, [...kinds]),
)
const columns = {
  id: entities.id,
  revision: entities.revision,
  name: entities.name,
  type: entities.type,
  slug: entities.slug,
}

export async function publicIndex() {
  return (await db.select(columns).from(entities).where(visible).orderBy(entities.name)) as Entry[]
}

// A completed job shares the chapter UUID. Resolve links with current public visibility on every read.
export async function chapterReferences(id: string): Promise<Result[] | null> {
  const [job] = await db
    .select({ ids: ingestionJobs.extractedEntities })
    .from(ingestionJobs)
    .where(and(eq(ingestionJobs.id, id), eq(ingestionJobs.inputType, 'thaveus')))
  if (!job) return null
  const ids = (job.ids || []).filter((v): v is string => typeof v === 'string')
  if (!ids.length) return []
  const pages = (await db
    .select(columns)
    .from(entities)
    .where(and(visible, inArray(entities.id, ids)))) as Entry[]
  return ids.flatMap((key) => {
    const e = pages.find((p) => p.id === key)
    return e ? [{ name: e.name, href: pageUrl(e.type, e.slug) }] : []
  })
}

const firstCampaign = { slug: 'improvaveis-de-solaria', name: 'Os Improváveis de Solária' }
export async function destinations() {
  const rows = await db
    .select({ name: campaigns.name, slug: campaigns.slug, last: max(sessionLogs.chapterNumber) })
    .from(campaigns)
    .leftJoin(sessionLogs, eq(sessionLogs.campaignId, campaigns.id))
    .groupBy(campaigns.id)
    .orderBy(campaigns.name)
  return rows.length
    ? rows.map(({ name, slug, last }) => ({ name, slug, next: (last ?? 0) + 1 }))
    : [{ ...firstCampaign, next: 1, initial: true }]
}

export async function publish(
  input: unknown,
  userId: string,
  reportId?: string,
  bookmark?: { id: string; version: number },
) {
  const { title, story, chapter, records } = publishSchema.parse(input)
  const selected = records.filter((r) => r.action !== 'skip')
  if (!chapter && (!selected.length || selected.some((r) => r.action === 'link')))
    throw new Conflict('Escolha ao menos uma alteração de ficha. Referências exigem uma crônica.')
  const writer = { updatedBy: userId, updatedBySource: 'member' as const, updatedAt: new Date() }
  return db.transaction(async (tx) => {
    // Serialize competing approvals, including the first chapter of an empty wiki.
    await tx.execute(sql`select pg_advisory_xact_lock(73192310)`)
    if (bookmark) {
      const removed = await tx.execute(
        sql`delete from thaveus_private.drafts where owner_id=${userId} and id=${bookmark.id} and version=${bookmark.version} returning id`,
      )
      if (!removed.rows.length)
        throw new Conflict('A versão salva mudou. Reabra o rascunho antes de publicar.')
    }
    const results: Result[] = []
    const links: string[] = []
    const seen = new Set<string>()
    for (const r of selected) {
      if (r.action !== 'link' && !r.note) throw new Conflict('Preencha o texto de cada alteração.')
      let slug = slugify(r.name)
      if (r.action === 'create') {
        if (r.id || !slug) throw new Conflict('Confira o nome da nova página.')
        const pages = await tx
          .select(columns)
          .from(entities)
          .where(and(visible, eq(entities.type, r.type)))
        if (pages.some((e) => slugify(e.name) === slug))
          throw new Conflict('Já existe uma ficha com esse nome. Selecione a página existente.')
        const values = {
          name: r.name,
          type: r.type,
          slug,
          description: r.note,
          data: { sections: ruleSections(r.rules) },
        }
        validateEntityInput(values)
        const [created] = await tx
          .insert(entities)
          .values({ ...values, ...writer, isSpoiler: false, status: 'published' })
          .returning({ id: entities.id })
        links.push(created.id)
      } else {
        if (!r.id) throw new Conflict('Selecione a ficha existente.')
        const [e] = await tx
          .select({ ...columns, data: entities.data })
          .from(entities)
          .where(and(visible, eq(entities.id, r.id)))
          .for('update')
        if (!e || e.type !== r.type || e.name !== r.name || e.revision !== r.revision)
          throw new Conflict(
            'Uma ficha mudou ou ficou indisponível. Atualize as referências antes de publicar.',
          )
        links.push(e.id)
        slug = e.slug
        if (r.action === 'append') {
          const sections = e.data?.sections ?? []
          if (!Array.isArray(sections)) throw new Conflict('Essa ficha precisa de revisão manual.')
          const data = {
            ...e.data,
            sections: [...sections, { title, content: r.note }, ...ruleSections(r.rules, title)],
          }
          validateEntityInput({ name: e.name, type: e.type, slug, data })
          await tx
            .update(entities)
            .set({ ...writer, data, revision: e.revision + 1 })
            .where(eq(entities.id, e.id))
        }
      }
      if (seen.has(slug)) throw new Conflict('A mesma ficha foi selecionada duas vezes.')
      seen.add(slug)
      const href = pageUrl(r.type, slug)

      results.push({ name: r.name, href })
    }
    if (chapter) {
      let [campaign] = await tx
        .select()
        .from(campaigns)
        .where(eq(campaigns.slug, chapter.campaign))
        .for('update')
      if (
        !campaign &&
        chapter.campaign === firstCampaign.slug &&
        !(await tx.select().from(campaigns).limit(1)).length
      ) {
        ;[campaign] = await tx
          .insert(campaigns)
          .values({ ...firstCampaign, status: 'active' })
          .returning()
      }
      if (!campaign) throw new Conflict('Confira a campanha escolhida.')
      const [taken] = await tx
        .select({ id: sessionLogs.id })
        .from(sessionLogs)
        .where(and(eq(sessionLogs.campaignId, campaign.id), eq(sessionLogs.chapterNumber, chapter.number)))
      if (taken) throw new Conflict('O capítulo já existe. Escolha outro número.')
      const [log] = await tx
        .insert(sessionLogs)
        .values({
          campaignId: campaign.id,
          chapterNumber: chapter.number,
          title,
          narration: story,
          datePlayed: chapter.date,
          status: 'published',
        })
        .returning({ id: sessionLogs.id })
      await tx.insert(ingestionJobs).values({
        id: log.id,
        inputType: 'thaveus',
        status: 'published',
        inputData: { userId },
        extractedEntities: links,
      })
      if (reportId)
        await tx.execute(sql`update thaveus_private.readings set chapter_id=${log.id}, title=${title}
        where owner_id=${userId} and report_id=${reportId} and chapter_id is null`)
      results.unshift({ name: title, href: '/sessions/' + campaign.slug + '/' + chapter.number })
    }
    return results
  })
}

export async function publicSources(query: string, focus?: string) {
  const key = '-' + slugify(query) + '-'
  const terms = new Set(key.split('-').filter((w) => w.length >= 4))
  const names = await publicIndex()
  const ranked = names
    .map((e) => {
      const name = slugify(e.name)
      const score =
        e.name === focus
          ? 1000
          : key.includes('-' + name + '-')
            ? 100 + name.length
            : name.split('-').filter((w) => terms.has(w)).length
      return { id: e.id, score }
    })
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
  const keywords = Array.from(terms)
    .filter(
      (w) =>
        ![
          'sobre',
          'como',
          'para',
          'qual',
          'voce',
          'onde',
          'quem',
          'essa',
          'esta',
          'esse',
          'mais',
          'pode',
          'falar',
          'quero',
          'aqui',
          'tinha',
          'sabe',
          'isso',
          'ainda',
          'quando',
          'dele',
          'dela',
        ].includes(w),
    )
    .slice(0, 10)
  const search = sql`to_tsquery('simple',${keywords.join(' | ')})`
  const prose = sql`to_tsvector('simple',left(coalesce(${entities.description},'') || ' ' || coalesce(${entities.data}->'sections','[]'::jsonb)::text, 100000))`
  const related = keywords.length
    ? await db
        .select({ id: entities.id })
        .from(entities)
        .where(and(visible, sql`${prose} @@ ${search}`))
        .orderBy(sql`ts_rank(${prose},${search}) desc`)
        .limit(3)
    : []
  const narration = sql`to_tsvector('simple',left(${sessionLogs.narration},100000))`
  const chapters = keywords.length
    ? await db
        .select({
          name: sessionLogs.title,
          content: sessionLogs.narration,
          slug: campaigns.slug,
          chapter: sessionLogs.chapterNumber,
        })
        .from(sessionLogs)
        .innerJoin(campaigns, eq(campaigns.id, sessionLogs.campaignId))
        .where(and(eq(sessionLogs.status, 'published'), sql`${narration} @@ ${search}`))
        .orderBy(sql`ts_rank(${narration},${search}) desc`)
        .limit(2)
    : []
  const logs = chapters.map((row) => ({
    name: row.name,
    href: '/sessions/' + row.slug + '/' + row.chapter,
    content: row.content.slice(0, 3500),
  }))
  if (!ranked.length && !related.length) return logs
  const rows = await db
    .select({ ...columns, description: entities.description, data: entities.data })
    .from(entities)
    .where(
      and(
        visible,
        inArray(
          entities.id,
          [...ranked, ...related].map((r) => r.id),
        ),
      ),
    )
  return rows
    .filter((e) => e.type !== 'session')
    .map((e) => {
      const parts = [
        e.description || '',
        ...getWikiSections(e.data ?? {}).map((s) => s.title + ' ' + s.content),
      ]
      const content = parts
        .sort((a, b) => relevance(b) - relevance(a))
        .join('\n')
        .slice(0, 4500)
      function relevance(part: string) {
        return slugify(part)
          .split('-')
          .filter((w) => terms.has(w)).length
      }
      return { name: e.name, href: pageUrl(e.type as Entry['type'], e.slug), content }
    })
    .concat(logs)
}
