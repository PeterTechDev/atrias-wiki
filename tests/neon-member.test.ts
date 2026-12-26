import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { randomUUID } from 'node:crypto'

async function main() {
  process.env.NEXT_PUBLIC_WIKI_PROVIDER = 'neon'
  const { memberHeaders } = await import('../src/lib/memberClient')
  const { lookupNeonMember } = await import('../src/lib/wikiAuth')
  const id = randomUUID()
  const user = { id, name: 'Teste' }
  const lookup = mock.fn<() => Promise<{ id: string } | null>>(async () => user)
  const endpoint = 'https://wiki.example/api/wiki/favorites'
  const headers = await memberHeaders(id)
  assert.deepEqual(headers, { 'X-Wiki-Account': id })
  const request = () => new Request(endpoint, { headers })
  assert.deepEqual(await lookupNeonMember(request(), lookup), { state: 'member', user })
  lookup.mock.mockImplementation(async () => ({ id: randomUUID() }))
  assert.equal((await lookupNeonMember(request(), lookup)).state, 'absent')
  lookup.mock.mockImplementation(async () => null)
  assert.equal((await lookupNeonMember(request(), lookup)).state, 'absent')
  lookup.mock.mockImplementation(async () => { throw new Error('offline') })
  assert.equal((await lookupNeonMember(request(), lookup)).state, 'unavailable')
  console.log('Neon members: signed in, changed, absent and unavailable passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
