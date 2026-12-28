const { Client } = require("pg")
const fs = require("node:fs")
const url=require('./local-db.cjs')('atrias_revisao_22')
const client = new Client({
  connectionString: url.href,
  connectionTimeoutMillis: 10000,
})
async function snapshot() {
  await client.connect()
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
  const rows = async sql => (await client.query(sql)).rows
  const entities = await rows(`SELECT name, type, slug, description, data, source_file,
    is_spoiler, status, archived_at FROM entities ORDER BY slug`)
  const sessions = await rows(`SELECT c.name AS campaign, s.chapter_number, s.title,
    s.narration, s.status FROM session_logs s JOIN campaigns c ON c.id=s.campaign_id
    ORDER BY c.name, s.chapter_number`)
  await client.query("ROLLBACK")
  process.stdout.write(JSON.stringify({entities,sessions}))
}
snapshot().catch(err => {console.error(err.message); process.exitCode=1}).finally(()=>client.end())
