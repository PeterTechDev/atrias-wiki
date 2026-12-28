import assert from 'node:assert/strict'
import { test } from 'node:test'
import { meterVertex, track, type Entry } from '../src/lib/thaveusMeter'

const call = (model = 'gemini-3.1-flash-lite') =>
  meterVertex(model, async () =>
    Response.json({
      candidates: [{ text: 'private' }],
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 500, thoughtsTokenCount: 100 },
    }),
  )
test('parallel players, multi-stage revisions and response privacy', async () => {
  const entries: Entry[] = []
  const save = async (row: Entry) => {
    entries.push(row)
  }
  await Promise.all([
    track(
      'a',
      'revise',
      async () => {
        await call()
        return call()
      },
      save,
    ),
    track('b', 'talk', () => call(), save),
  ])
  assert.equal(entries.length, 2)
  assert.equal(entries.find((e) => e.owner === 'a')?.calls.length, 2)
  assert.equal(entries.find((e) => e.owner === 'b')?.usd, 0.00115)
  assert(!JSON.stringify(entries).includes('private'))
})
test('keep known cost on failure, flag unknown model and ignore non-Vertex', async () => {
  const entries: Entry[] = []
  const save = async (row: Entry) => {
    entries.push(row)
  }
  await track('a', 'talk', async () => new Response(), save)
  await track(
    'a',
    'revise',
    async () => {
      await call()
      await call('unknown')
      return new Response(null, { status: 503 })
    },
    save,
  )
  assert.equal(entries.length, 1)
  assert.equal(entries[0].success, false)
  assert.equal(entries[0].incomplete, true)
  assert.equal(entries[0].usd, 0.00115)
})
