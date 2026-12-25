import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import plugin from '../scripts/opencode/checkpoint.mjs'

test('only verified copies survive a later failing edit', async t => {
  const old = process.env.ATRIAS_CHECKPOINT
  const dir = await mkdtemp(join(tmpdir(), 'atrias-test-'))
  t.after(async () => {
    if (old === undefined) delete process.env.ATRIAS_CHECKPOINT
    else process.env.ATRIAS_CHECKPOINT = old
    await rm(dir, { recursive: true, force: true })
  })
  const directory = join(dir, 'repo')
  const verifier = join(dir, 'verify.cjs')
  await mkdir(join(directory, 'src'), { recursive: true })
  await writeFile(verifier, "if (require('fs').readFileSync('src/a.ts','utf8') !== 'good') process.exit(1)")
  process.env.ATRIAS_CHECKPOINT = JSON.stringify({ files: ['src/../a.ts'], verifier })
  await assert.rejects(plugin({ directory }), /relative/)
  process.env.ATRIAS_CHECKPOINT = JSON.stringify({ files: ['src/a.ts'], verifier })
  const hooks = await plugin({ directory })
  async function edit(text) {
    await writeFile(join(directory, 'src/a.ts'), text)
    const result = { output: '' }
    await hooks['tool.execute.after']({ tool: 'edit' }, result)
    return result.output
  }
  const good = await edit('good')
  assert.match(good, /Checkpoint passed/)
  const saved = good.split('snapshot: ')[1]
  t.after(() => rm(saved, { recursive: true, force: true }))
  assert.match(await edit('bad'), /failed/)
  assert.equal(await readFile(join(saved, 'src/a.ts'), 'utf8'), 'good')
  assert.equal(await readFile(join(directory, 'src/a.ts'), 'utf8'), 'bad')
})
