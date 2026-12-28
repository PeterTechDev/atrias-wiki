import { db } from '@/db'
import { sql } from 'drizzle-orm'
import { track, type Entry } from '@/lib/thaveusMeter'

async function save(row: Entry) {
  await db.execute(sql`insert into thaveus_private.interactions(owner_id,kind,success,calls,usd,incomplete)
    values (${row.owner},${row.kind},${row.success},${JSON.stringify(row.calls)}::jsonb,${row.usd},${row.incomplete})`)
}

export function metered<T extends Response>(owner: string, kind: Entry['kind'], run: () => Promise<T>) {
  return track(owner, kind, run, save)
}
