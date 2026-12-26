import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { getMigrations } from 'better-auth/db/migration'
import * as options from '../src/lib/wikiAccountOptions.ts'
import { readAccounts, checkTarget } from './check-legacy-accounts.mjs'
import assert from 'node:assert/strict'

async function migrate() {
  const wikiAccountOptions = options.wikiAccountOptions ?? options.default?.wikiAccountOptions
  assert(wikiAccountOptions?.user.modelName === 'wiki_auth_user')
  const accounts = await readAccounts(process.argv[2])
  const database = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED })
  const db = await database.connect()
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    const before = await checkTarget(db, accounts)
    assert(before.eligible === 2 && before.compatible === 2 && before.unique === 2)
    assert(before.links.every(l => l.profiles === 1))
    assert(Object.values(before.conflicts).every(n => n === 0))
    const plan = await getMigrations({ ...wikiAccountOptions, database })
    const tables = plan.toBeCreated.map(t => t.table)
    assert.deepEqual(tables.sort(), ['wiki_auth_account', 'wiki_auth_limit', 'wiki_auth_session', 'wiki_auth_user', 'wiki_auth_verification'])
    assert(!plan.toBeAdded.length && !plan.unsafeChanges.length)
    await db.query(await plan.compileMigrations())
    for (const table of tables) {
      await db.query('alter table public.' + table + ' enable row level security')
      await db.query('revoke all on public.' + table + ' from public')
    }
    for (const { id, email, password } of accounts) {
      await db.query(`insert into wiki_auth_user (id,name,email,"emailVerified","createdAt","updatedAt")
        select id,display_name,$2,true,now(),now() from wiki_profiles where id=$1`, [id, email])
      await db.query(`insert into wiki_auth_account (id,"userId","accountId","providerId",password,"createdAt","updatedAt")
        values ($1,$2,$3,'credential',$4,now(),now())`, [randomUUID(), id, id, password])
      const { rowCount } = await db.query(`select 1 from wiki_auth_user u join wiki_auth_account a on a."userId"=u.id
        where u.id=$1 and u.email=$2 and a.password=$3 and a."accountId"=u.id::text`, [id, email, password])
      assert(rowCount === 1)
    }
    const after = await checkTarget(db, accounts)
    assert.deepEqual(after.links, before.links)
    assert(after.conflicts['public.wiki_auth_user'] === 2)
    await db.query('COMMIT')
    console.log('Verified both imported accounts and unchanged links:', after.links)
  } catch (err) {
    await db.query('ROLLBACK')
    throw err
  } finally {
    db.release()
    await database.end()
  }
}

migrate().catch(err => {
  console.error('Import aborted:', err.code ?? err.name, err.table ?? '', err.column ?? '')
  process.exitCode = 1
})
