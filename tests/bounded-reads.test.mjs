import assert from 'node:assert/strict'
import test from 'node:test'
import plugin from '../scripts/opencode/bounded-reads.mjs'

const hooks = await plugin()
test('limits omitted and excessive reads while preserving explicit smaller ranges', async () => {
  for (const [requested, expected] of [[undefined, 60], [900, 60], [7, 7]]) {
    const args = { filePath: 'src/file', offset: 696, limit: requested }
    await hooks['tool.execute.before']({ tool: 'read' }, { args })
    assert.deepEqual(args, { filePath: 'src/file', offset: 696, limit: expected })
  }
})
test('clips large lines with a continuation hint and leaves edits alone', async () => {
  const output = '696: foo\n697: ' + 'x'.repeat(5000)
  const result = { output }
  await hooks['tool.execute.after']({ tool: 'edit', args: {} }, result)
  assert.equal(result.output, output)
  await hooks['tool.execute.after']({ tool: 'read', args: {} }, result)
  assert.match(result.output, /^696: foo\n.*offset=697/)
  assert.ok(result.output.length < 4600)
})
