import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sql } from 'drizzle-orm'
import { db } from '../src/db'
import { voiceClip, saveReading, recordings, replay, audioPart } from '../src/db/queries/thaveusAudio'
import { passages } from '../src/lib/thaveusReadings'

test('Áudios persistem por conta, em ordem, sem pagar duas vezes pelo mesmo trecho', async () => {
  assert.match(process.env.DATABASE_URL || '', /@127\.0\.0\.1:55432\/atrias_wiki$/)
  const owner = crypto.randomUUID()
  const other = crypto.randomUUID()
  const text = 'a'.repeat(3000) + 'b'
  const data = {
    reportId: crypto.randomUUID(),
    kind: 'story' as const,
    title: 'Teste',
    original: 'Origem',
    text,
  }
  let calls = 0
  const generate = async (s: string) => {
    calls++
    return 'data:audio/mpeg;base64,' + Buffer.from(s).toString('base64')
  }
  try {
    await assert.rejects(saveReading(owner, data))
    for (const part of passages(text))
      await Promise.all([voiceClip(owner, part, generate), voiceClip(owner, part, generate)])
    assert.equal(calls, 2)
    await saveReading(owner, data)
    await saveReading(owner, data)
    const list = await recordings(owner, null, 0)
    assert.equal(list.length, 1)
    const id = String(list[0].id)
    assert.equal((await replay(owner, id))?.original, data.original)
    assert.equal((await audioPart(owner, id, 1))?.toString(), 'b')
    assert.equal((await audioPart(owner, id, 0))?.length, 3000)
    assert.deepEqual(await recordings(other, null, 0), [])
    assert.equal(await replay(other, id), null)
    assert.equal(await audioPart(other, id, 0), undefined)
    assert.equal(calls, 2)
  } finally {
    await db.execute(sql`delete from thaveus_private.readings where owner_id=${owner}`)
    await db.execute(sql`delete from thaveus_private.clips where owner_id=${owner}`)
  }
})
