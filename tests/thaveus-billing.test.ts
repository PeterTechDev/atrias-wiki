import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pendingCost, summarize } from '../src/lib/thaveusBilling'
import { billingQuery, parseHour } from '../src/lib/thaveusExport'
const t = Date.parse('2026-12-30T10:00:00Z'),
  hour = 3600000
const anchor = { at: t - hour, balance: 34.89, allowance: 61.02, rate: 6.102 }
const item = (id: string, start = t) => ({
  start,
  end: start + hour,
  cost: 2,
  promo: 2,
  credits: 2,
  rate: 6,
  ids: [id],
})
test('opening grant not renewed, partial history and missing data', () => {
  assert.equal(summarize([], anchor, 'initial', t, t + hour).balance, 34.89)
  assert.equal(summarize([item('initial')], anchor, 'initial', t, t + hour).balance, 32.89)
  assert.equal(summarize([item('initial')], anchor, null, t, t + hour).added, 0)
})
test('new monthly ID counted once across replays, adjustments and month boundary', () => {
  const hours = [item('initial'), item('new', t + hour), item('new', t + 2 * hour)]
  const report = summarize(hours, anchor, 'initial', t, t + 3 * hour)
  assert.equal(report.added, 60)
  assert.equal(report.applied, 6)
  assert.equal(report.balance, 88.89)
  assert.deepEqual(summarize(hours, anchor, 'initial', t, t + 3 * hour), report)
  const january = summarize(hours, anchor, 'initial', t + 100 * hour, t + 200 * hour)
  assert.equal(january.grants, 0)
  assert.equal(january.balance, 88.89)
  assert.equal(january.cost, 0)
})
test('manual checkpoint and delayed hours do not double debit', () => {
  const hours = [item('initial'), item('new', t + hour)]
  const pending = [
    { ms: t + 120, usd: 1 },
    { ms: t + 2 * hour, usd: 2 },
  ]
  assert.equal(pendingCost(hours, pending, t, t + 3 * hour, 6), 12)
  assert.equal(pendingCost([], pending, t, t + 3 * hour, 6), 18)
  assert.equal(summarize(hours, { ...anchor, at: t + 2 * hour }, 'initial', t, t + 3 * hour).balance, 34.89)
})
test('parse exported credits and reject unrecognized currencies and sources', () => {
  const record = ['1', '3601', '2', '1', '1', '["grant","grant"]', '6', 'BRL', 'BRL']
  assert.deepEqual(parseHour(record).ids, ['grant'])
  assert.throws(() => parseHour([...record.slice(0, 8), 'USD']))
  assert.throws(() => billingQuery('example', 'invalid'))
})
