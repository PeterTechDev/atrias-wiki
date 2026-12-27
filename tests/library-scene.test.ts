import assert from 'node:assert/strict'
import test from 'node:test'
import { ramp, skyPoints } from '../src/app/librarySky'

test('flight is bounded, reversible and has no jump at either end', () => {
  const travel = Array.from({ length: 101 }, (_, i) => ramp(0, 0.88, i / 100))
  assert.equal(ramp(0, 0.88, -1), 0)
  assert.equal(ramp(0, 0.88, 2), 1)
  for (const [i, value] of travel.entries()) {
    if (i) assert.ok(value >= travel[i - 1] && value - travel[i - 1] < 0.02)
  }
  assert.deepEqual(
    travel.reverse(),
    Array.from({ length: 101 }, (_, i) => ramp(0, 0.88, (100 - i) / 100)),
  )
})

test('star positions survive redraws and use separate phases and depths', () => {
  const { stars, outline } = skyPoints()
  assert.deepEqual(skyPoints(), { stars, outline })
  assert.equal(new Set(stars.map((s) => s.phase)).size, stars.length)
  assert.ok(stars.every((s) => s.z >= 0 && s.z < 1 && s.speed > 0))
  assert.ok(outline.length > 300)
  assert.ok(outline.every((s) => Math.abs(s.x) < 260 && Math.abs(s.y) < 270))
})
