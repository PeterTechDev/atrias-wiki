import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { hash } from 'bcryptjs'
import { wikiAccountOptions } from '../src/lib/wikiAccountOptions'

async function main() {
  // SQLite is built in on Node 22.13+, ahead of the repo's Node 20 typings.
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
  const db = new DatabaseSync(':memory:')
  const auth = betterAuth({
    ...wikiAccountOptions,
    secret: randomBytes(32).toString('hex'),
    baseURL: 'http://localhost:3245',
    database: db,
  })
  const { runMigrations } = await getMigrations(auth.options)
  await runMigrations()
  const id = randomUUID()
  const email = 'legacy@example.com'
  const password = randomBytes(24).toString('hex')
  const now = Date.now()
  db.prepare('insert into wiki_auth_user (id, name, email, emailVerified, createdAt, updatedAt) values (?,?,?,1,?,?)')
    .run(id, 'Mestre', email, now, now)
  db.prepare('insert into wiki_auth_account (id, userId, accountId, providerId, password, createdAt, updatedAt) values (?,?,?,?,?,?,?)')
    .run(randomUUID(), id, id, 'credential', await hash(password, 10), now, now)
  const signedIn = await auth.api.signInEmail({ body: { email, password } })
  assert.equal(signedIn.user.id, id)
  assert.equal(signedIn.user.emailVerified, true)
  const nextPassword = randomBytes(24).toString('hex')
  const session = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
  const headers = new Headers({ cookie: session.headers.getSetCookie().map(item => item.split(';')[0]).join('; ') })
  const changed = await auth.api.changePassword({
    headers, body: { currentPassword: password, newPassword: nextPassword, revokeOtherSessions: true },
  })
  assert.equal(changed.user.id, id)
  assert.equal(await auth.api.getSession({ headers }), null)
  assert.equal((await auth.api.signInEmail({ body: { email, password: nextPassword } })).user.id, id)
  const fresh = { email: 'new@example.com', name: 'Teste', password: randomBytes(24).toString('hex') }
  const signup = await auth.api.signUpEmail({ body: fresh })
  assert.notEqual(signup.user.id, id)
  assert.equal((await auth.api.signInEmail({ body: fresh })).user.id, signup.user.id)
  db.close()
  console.log('Synthetic bcrypt import and native signup/login preserved distinct IDs')
}

main().catch(e => { console.error(e.message); process.exitCode = 1 })
