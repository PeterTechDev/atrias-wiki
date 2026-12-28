import pg from 'pg'
if (!process.env.DATABASE_URL) throw Error('Missing DATABASE_URL')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  await client.query('select wiki_feedback.expire_data()')
} finally {
  await client.end()
}
