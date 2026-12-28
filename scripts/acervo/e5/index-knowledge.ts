import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { indexInbox } from './index-inbox'
import { localClient } from './local-e5'
import { join } from 'node:path'

async function main() {
  const archive = process.env.ATRIAS_ARCHIVE
  const cache = process.env.ATRIAS_CACHE
  if (!archive || !cache) throw Error('Configure o acervo e o cache')
  const root = join(cache,'acervo')
  execFileSync('python', ['-X','utf8','scripts/acervo/e5/acervo.py',archive],{stdio:'inherit'})
  const manifest = JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'))
  const db = localClient()
  await db.connect()
  try {
    await db.query('BEGIN')
    await db.query('SET LOCAL search_path TO public')
    const stats = await indexInbox(db, root, manifest)
    await db.query('COMMIT')
    console.table(stats)
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    await db.end()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
