import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveNotebook, resume, shelf, removeNotebook } from '../src/db/queries/thaveusDraft'
import { preserveDoubts, missingDoubts } from '../src/lib/thaveusFidelity'
import { db } from '../src/db'
import { sql } from 'drizzle-orm'
test('Uma impressão do Gizmo continua sendo atribuída, inclusive antes de publicar', () => {
  const text = 'Idris entregou a bússola. Gizmo achou que a agulha apontava para o norte. Ninguém conferiu.'
  const changed = text.replace('achou', 'observou')
  assert.deepEqual(missingDoubts(text, changed), ['Gizmo achou que a agulha apontava para o norte.'])
  assert.equal(preserveDoubts(text, changed), text)
  assert.equal(preserveDoubts(text, changed.replace(' Ninguém conferiu.', '')), text)
  assert.equal(
    preserveDoubts(text + '\n\nSó como observação.', changed.replace(' Ninguém conferiu.', '')),
    text,
  )
  assert.equal(preserveDoubts(text, text.replace('achou', 'supôs')), text.replace('achou', 'supôs'))
  assert.deepEqual(missingDoubts('Idris chegou.', changed), [])
})
test('Rascunho privado preserva edição incompleta, não salva áudio e não aceita edições desatualizadas', async () => {
  assert.match(process.env.DATABASE_URL || '', /@127\.0\.0\.1:55432\/atrias_wiki$/)
  const owner = crypto.randomUUID(),
    other = crypto.randomUUID(),
    id = crypto.randomUUID()
  const data = {
    name: 'Caaelyn',
    section: 'character',
    engine: 'vertex',
    original: 'Um elfo.',
    followup: '',
    instruction: 'Corrigir',
    dialogue: [{ message: 'Um elfo.', reply: 'E depois?', sources: [], repetido: false, speech: 'privado' }],
    turn: {
      narrator: 'off',
      draft: { title: '', story: '', records: [] },
      reply: 'Revisar',
      history: [],
      speech: 'privado',
    },
    undo: [],
    chapter: false,
    campaign: 'at',
    date: '2026-12-24',
    number: '2',
    autoLinks: true,
  }
  try {
    const b = await saveNotebook(owner, { id, version: 0 }, data)
    assert.equal((await shelf(owner)).length, 1)
    assert.equal((await shelf(other)).length, 0)
    assert.equal((await resume(owner, id)).snapshot.instruction, 'Corrigir')
    assert.ok(!JSON.stringify((await resume(owner, id)).snapshot).includes('privado'))
    await assert.rejects(resume(other, id))
    await assert.rejects(removeNotebook(other, b))
    const latest = await saveNotebook(owner, b, { ...data, instruction: 'Novo texto' })
    await assert.rejects(saveNotebook(owner, b, data))
    await assert.rejects(removeNotebook(owner, b))
    assert.equal((await resume(owner, id)).snapshot.instruction, 'Novo texto')
    await removeNotebook(owner, latest)
    await assert.rejects(resume(owner, id))
  } finally {
    await db.execute(sql`delete from thaveus_private.drafts where owner_id=${owner}`)
  }
})
