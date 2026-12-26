import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { singleDraft, soulConversation } from '../src/lib/thaveusSingle'

const original = 'Lia viu uma vela.'
const input = { original, instruction: '', history: [], draft: null }
test('O mesmo SOUL orienta a conversa e a única chamada de redação', async () => {
  const prev = process.env.THAVEUS_VERTEX_DRAFT_MODEL
  process.env.THAVEUS_VERTEX_DRAFT_MODEL = 'gemini-3.1-pro-preview'
  try {
    const voice = (await soulConversation()).split('\n')[0]
    assert.match(voice, /Thaveus/)
    let calls = 0
    const result = await singleDraft(input, 'vertex', [], [], undefined, async (stage, system, data) => {
      calls++
      assert.equal(stage, 'write')
      assert.ok(system.startsWith(voice))
      assert.equal(Reflect.get(data, 'original'), original)
      return { title: 'Vela', story: original, reply: 'Aqui está.', records: [], rules: [{label:'Alcance',value:'3 metros'},{label:'Duração',value:'1 minuto'}], approved: true }
    })
    assert.equal(calls, 1)
    assert.ok(!('approved' in result.entry))
    assert.equal(result.entry.rules, 'Alcance | 3 metros\nDuração | 1 minuto')
    await assert.rejects(singleDraft(input, 'vertex', [], [], undefined, async () => {
      calls++
      return {}
    }), /rascunho/)
    assert.equal(calls, 2)
  } finally {
    if (prev === undefined) delete process.env.THAVEUS_VERTEX_DRAFT_MODEL
    else process.env.THAVEUS_VERTEX_DRAFT_MODEL = prev
  }
})
