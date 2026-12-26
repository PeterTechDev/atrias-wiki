import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from 'pg'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import assert from 'node:assert/strict'

const env = process.env
const dir = process.argv[2]
const branch = env.NEON_BRANCH_ID
const origin = env.AWS_ENDPOINT_URL_S3
const oldOrigin = 'https://janxtcbtksxrbghuoogd.supabase.co/storage/v1/object/public'
assert(branch?.startsWith('br-') && branch !== 'br-solitary-frost-aiepeppo')
assert(new URL(origin).hostname.startsWith(branch + '.storage.'))
assert(env.DATABASE_URL && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION)
const { profiles, objects } = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'))
const db = new Client({ connectionString: env.DATABASE_URL })
const client = new S3Client({
  endpoint: origin, forcePathStyle: true, region: env.AWS_REGION,
  requestChecksumCalculation: 'WHEN_REQUIRED',
})
await db.connect()
try {
  const { rows: [row] } = await db.query("select current_setting('neon.branch_id', true) as branch")
  assert.equal(row.branch, branch, 'Wrong database branch')
  for (const path of objects) {
    assert(/^(avatars|wiki-media)\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpeg|png|webp)$/.test(path))
    const [Bucket, ...parts] = path.split('/')
    const Body = await readFile(join(dir, path))
    await client.send(new PutObjectCommand({
      Bucket, Key: parts.join('/'), Body, ContentType: 'image/' + path.split('.').pop(),
    }))
    const response = await fetch(origin + '/' + path)
    assert(response.ok && Body.equals(Buffer.from(await response.arrayBuffer())), 'Image verification failed')
  }
  await db.query('begin')
  await db.query(await readFile(new URL('./neon-profiles.sql', import.meta.url), 'utf8'))
  for (const profile of profiles) {
    await db.query('insert into wiki_profiles(id,display_name,avatar) values ($1,$2,$3) on conflict do nothing',
      [profile.id, profile.display_name, profile.avatar.replace(oldOrigin, origin)])
  }
  const updated = await db.query(`update entities set image=replace(image,$1,$2), data=replace(data::text,$1,$2)::jsonb
    where strpos(image,$1)>0 or strpos(data::text,$1)>0`, [oldOrigin + '/', origin + '/'])
  await db.query('commit')
  console.log({ profiles: profiles.length, objects: objects.length, updated: updated.rowCount })
} catch (error) {
  await db.query('rollback')
  throw error
} finally {
  await db.end()
}
