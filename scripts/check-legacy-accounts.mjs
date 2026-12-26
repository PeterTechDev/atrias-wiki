import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { Client } from 'pg'

export async function readAccounts(path) {
  const dump = gunzipSync(await readFile(path)).toString('utf8')
  const rows = dump.split('COPY auth.users (')[1]?.split('\n\\.')[0].split('\n')
  assert(rows?.length === 3, 'Expected exactly two users')
  const columns = rows.shift().split(')')[0].split(', ')
  return rows.map(line => {
    const fields = line.split('\t')
    function get(key) {
      const value = fields[columns.indexOf(key)]
      return value === '\\N' ? null : value
    }
    const email = get('email')?.trim().toLowerCase()
    const id = get('id')
    const password = get('encrypted_password')
    const eligible = !!email && !email.includes('\\') && !!get('email_confirmed_at')
      && !get('deleted_at') && !get('banned_until') && get('is_anonymous') === 'f'
      && get('role') === 'authenticated' && !get('is_sso_user')?.startsWith('t')
    const compatible = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(password ?? '')
    return { id, email, password, eligible, compatible }
  })
}

export async function checkTarget(db, accounts) {
  const { rows: [target] } = await db.query("select current_setting('neon.branch_id', true) as branch")
  assert(target.branch === 'br-old-bar-aiq82ozl', 'Expected PR 68 database')
  const ids = accounts.map(u => u.id)
  const emails = accounts.map(u => u.email)
  const { rows } = await db.query(
    'select (select count(*)::int from wiki_profiles where id = x.id) profiles,' +
    ' (select count(*)::int from entity_favorites where user_id=x.id) favorites,' +
    ' (select count(*)::int from wiki_dms where user_id=x.id) dm,' +
    ' (select count(*)::int from entities where updated_by=x.id) edits' +
    ' from unnest($1::uuid[]) with ordinality x(id,n) order by n', [ids])
  const { rows: [state] } = await db.query(
    "select to_regclass('neon_auth.user') is not null as managed, to_regclass('public.wiki_auth_user') is not null as local")
  const conflicts = {}
  for (const table of [state.managed && 'neon_auth."user"', state.local && 'public.wiki_auth_user'].filter(Boolean)) {
    const result = await db.query('select count(*)::int as n from ' + table +
      ' where lower(email)=any($1::text[]) or id::text=any($2::text[])', [emails, ids])
    conflicts[table] = result.rows[0].n
  }
  return { compatible: accounts.filter(a=>a.compatible).length, eligible: accounts.filter(a=>a.eligible).length,
    unique: new Set(emails).size, links: rows, conflicts }
}

async function main() {
  const accounts = await readAccounts(process.argv[2])
  const db = new Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    await db.query('BEGIN READ ONLY')
    console.log(JSON.stringify(await checkTarget(db, accounts)))
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('Account check failed', e.code ?? e.name); process.exitCode = 1 })
}
