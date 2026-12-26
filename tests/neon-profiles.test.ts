import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'

async function main() {
  assert(process.env.DATABASE_URL)
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
  Object.assign(globalThis, { pool })
  try {
    await pool.query('begin')
    const schema = readFileSync('scripts/neon-profiles.sql', 'utf8').replaceAll('public.wiki_profiles', 'pg_temp.wiki_profiles')
    await pool.query(schema)
    await pool.query(schema)
    const { wikiProfile } = await import('../src/lib/neonProfiles')
    const id = randomUUID()
    const name = 'Mestre de Átrias'
    await pool.query('insert into pg_temp.wiki_profiles(id, display_name) values ($1, $2)', [id, name])
    assert.equal((await wikiProfile(id))?.display_name, name)
    assert.equal(await wikiProfile(randomUUID()), null)
    console.log('Neon profiles: schema replay, UUID lookup and missing user passed')
  } finally {
    await pool.query('rollback')
    await pool.end()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
