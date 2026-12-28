import assert from 'node:assert/strict'
import { GLIDE_SECONDS, PLATFORMS, WORLD, floorBelow, newBody, press, step, type GizmoBody } from '../src/lib/gizmoGame'

const DT = 1 / 60
const run = (body: GizmoBody, seconds: number, direction = 0) => {
  for (let t = 0; t < seconds; t += DT) body = step(body, direction, DT)
  return body
}
const airTime = (body: GizmoBody, direction = 0) => {
  let seconds = 0, peak = body.y
  while (!body.grounded && seconds < 20) { body = step(body, direction, DT); seconds += DT; peak = Math.max(peak, body.y) }
  return { body, seconds, peak }
}

assert.ok(run(newBody(), 1, 1).x > 2, 'walks right')
assert.equal(run(newBody(), 60, -1).x, WORLD.left, 'stops at the edge of the world')

const jump = airTime(press(newBody()))
assert.ok(jump.body.grounded && jump.body.y === 0, 'a jump lands back on the ground')

const rising = run(press(newBody()), 0.3)
const glide = airTime(press(rising))
assert.ok(glide.peak > jump.peak && glide.seconds > jump.seconds + 1, 'a second press keeps him up longer')
assert.ok(glide.seconds < jump.seconds + GLIDE_SECONDS + 1, 'the glide runs out by itself')
assert.equal(glide.body.fuel, GLIDE_SECONDS, 'landing refills the boots')

const cut = press(run(press(rising), 0.4))
assert.equal(cut.gliding, false, 'a third press switches the boots off')
assert.equal(press({ ...rising, fuel: 0 }).gliding, false, 'empty boots do not light')

for (const { left, right, top } of PLATFORMS) {
  const landed = airTime({ ...newBody(), x: (left + right) / 2, y: top + 1, grounded: false }).body
  assert.equal(landed.y, top, `lands on the platform at ${top}`)
}
const walkedOff = run({ ...newBody(), x: 4.5, y: 0.9 }, 1, 1)
assert.equal(walkedOff.y, 0, 'walking off a platform falls to the ground')

// Every platform can be reached: the low ones with a jump, the outer ones only with the boots.
const reach = (from: number, takeoff: number, target: number, boots: boolean) => {
  const { left, right, top } = PLATFORMS[target]
  const direction = Math.sign((left + right) / 2 - takeoff)
  let body = press({ ...newBody(), x: takeoff, y: from })
  for (let t = 0; t < 5 && !body.grounded; t += DT) {
    if (boots && body.vy < 1 && !body.gliding && body.fuel === GLIDE_SECONDS) body = press(body)
    const inside = body.x > left + 0.4 && body.x < right - 0.4
    body = step(body, inside ? 0 : direction, DT)
  }
  return body.y === top
}
assert.ok(reach(0, 1.6, 0, false) && reach(0.9, 4.5, 1, false) && reach(0, -2.4, 3, false), 'low platforms need only a jump')
assert.ok(!reach(1.9, 7.4, 2, false) && reach(1.9, 7.4, 2, true), 'the right summit needs the boots')
assert.ok(!reach(1, -5.1, 4, false) && reach(1, -5.1, 4, true), 'the left summit needs the boots')
assert.equal(floorBelow(3, 0.5), 0, 'a platform overhead is not a floor')

console.log('gizmo-game: ok')
