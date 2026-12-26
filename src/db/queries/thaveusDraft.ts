import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { notebook, type Bookmark } from '@/lib/thaveusDraft'
import { Conflict } from './thaveus'

export async function shelf(owner: string) {
  return (
    await db.execute(sql`select id,version,updated_at as updated,
 coalesce(nullif(snapshot#>>'{target,name}',''),nullif(snapshot#>>'{turn,draft,title}',''),nullif(left(snapshot->>'original',72),''),nullif(snapshot->>'name',''),'Conversa') as title,
 snapshot ? 'turn' as review from thaveus_private.drafts where owner_id=${owner} order by updated_at desc`)
  ).rows
}
export async function resume(owner: string, id: string) {
  const row = (
    await db.execute<{ version: number; snapshot: unknown }>(
      sql`select version,snapshot from thaveus_private.drafts where owner_id=${owner} and id=${id}`,
    )
  ).rows[0]
  if (!row) throw new Conflict('Este rascunho não está mais disponível.')
  return { id, version: row.version, snapshot: notebook.parse(row.snapshot) }
}
export async function saveNotebook(owner: string, { id, version }: Bookmark, data: unknown) {
  const snapshot = JSON.stringify(notebook.parse(data))
  const result = await db.execute<{ version: number }>(
    version === 0
      ? sql`insert into thaveus_private.drafts(owner_id,id,snapshot) values(${owner},${id},${snapshot}::jsonb) on conflict do nothing returning version`
      : sql`update thaveus_private.drafts set snapshot=${snapshot}::jsonb,version=version+1,updated_at=now()
 where owner_id=${owner} and id=${id} and version=${version} returning version`,
  )
  if (!result.rows.length)
    throw new Conflict('Outra aba alterou este rascunho. Salve uma cópia para manter as duas versões.')
  return { id, version: result.rows[0].version }
}
export async function removeNotebook(owner: string, { id, version }: Bookmark) {
  const result = await db.execute(
    sql`delete from thaveus_private.drafts where owner_id=${owner} and id=${id} and version=${version} returning id`,
  )
  if (!result.rows.length)
    throw new Conflict('A conversa mudou em outra aba. Atualize a lista antes de excluir.')
  return { ok: true }
}
