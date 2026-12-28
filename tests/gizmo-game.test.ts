import assert from 'node:assert/strict'
import { GLIDE_SECONDS, HALF_WIDTH, MAX_SPEED, PLATFORMS, STEP, WORLD, floorBelow, newBody, press, release, step, type GizmoBody } from '../src/lib/gizmoGame'

const run = (body: GizmoBody, seconds: number, direction = 0) => {
  for (let t = 0; t < seconds; t += STEP) body = step(body, direction, STEP)
  return body
}
const airTime = (body: GizmoBody, direction = 0) => {
  let seconds = 0, peak = body.y
  while (!body.grounded && seconds < 20) { body = step(body, direction, STEP); seconds += STEP; peak = Math.max(peak, body.y) }
  return { body, seconds, peak }
}
const [book, stack, cabinet, chest, plank] = PLATFORMS

// Walking builds up speed, brakes, and stops at anything solid.
assert.ok(run(newBody(), 0.05, 1).vx < MAX_SPEED / 2, 'he does not start at full speed')
assert.equal(run(newBody(), 0.5, 1).vx, MAX_SPEED, 'he reaches full speed')
const braking = run({ ...newBody(), vx: MAX_SPEED }, 0.05)
assert.ok(braking.vx > 0 && run(braking, 0.3).vx === 0, 'he slides a little, then stops')
const blocked = run(newBody(), 3, 1)
assert.ok(blocked.x === book.left - HALF_WIDTH && blocked.vx === 0 && blocked.y === 0, 'a book on the desk blocks him')
assert.equal(run(newBody(), 3, -1).x, chest.right + HALF_WIDTH, 'the chest blocks him from the other side')
assert.equal(run({ ...newBody(), x: -5.5 }, 10, -1).x, WORLD.left, 'he walks under the plank to the end of the desk')

const full = airTime(press(newBody()))
assert.ok(full.body.grounded && full.body.y === 0 && full.peak > 1.3 && full.peak < 1.5, 'a jump lands back on the desk')
assert.ok(airTime(release(run(press(newBody()), 0.06))).peak < full.peak * 0.6, 'a short press is a short hop')

const rising = run(press(newBody()), 0.3)
const glide = airTime(press(rising))
assert.ok(glide.peak > full.peak && glide.seconds > full.seconds + 1, 'a second press keeps him up longer')
assert.ok(glide.seconds < full.seconds + GLIDE_SECONDS + 1, 'the glide runs out by itself')
assert.equal(glide.body.fuel, GLIDE_SECONDS, 'landing refills the boots')
assert.equal(press(run(press(rising), 0.4)).gliding, false, 'a third press switches the boots off')
assert.equal(press({ ...rising, fuel: 0 }).gliding, false, 'empty boots do not light')

const pastEdge = run({ ...newBody(), x: book.right + HALF_WIDTH - 0.01, y: book.top, vx: MAX_SPEED }, 0.05, 1)
assert.ok(!pastEdge.grounded && press(pastEdge).vy > 5 && !press(pastEdge).gliding, 'a press just after the edge still jumps')
let falling = press(newBody())
while (falling.vy >= 0 || falling.y > 0.2) falling = step(falling, 0, STEP)
assert.ok(run(press(falling), 0.1).vy > 3, 'a press just before landing jumps again')

for (const { left, right, top } of PLATFORMS) {
  assert.equal(airTime({ ...newBody(), x: (left + right) / 2, y: top + 1, grounded: false }).body.y, top, `lands on the surface at ${top}`)
}
assert.equal(run({ ...newBody(), x: 4.4, y: book.top }, 0.6, 1).y, 0, 'walking off a book falls to the desk')
assert.equal(floorBelow(-7, 0.5), 0, 'the plank overhead is not a floor')

// Every surface can be reached: the low ones with a jump, the cabinet and the plank only with the boots.
const reach = (from: number, takeoff: number, { left, right, top }: typeof book, boots: boolean) => {
  const middle = (left + right) / 2
  let body = press({ ...newBody(), x: takeoff, y: from })
  for (let t = 0; t < 5 && !body.grounded; t += STEP) {
    if (boots && body.vy < 1 && !body.gliding && body.fuel === GLIDE_SECONDS) body = press(body)
    body = step(body, Math.abs(middle - body.x) < 0.4 ? 0 : Math.sign(middle - body.x), STEP)
  }
  return body.y === top
}
assert.ok(reach(0, 1.4, book, false) && reach(book.top, 4.3, stack, false) && reach(0, -1.9, chest, false), 'low surfaces need only a jump')
assert.ok(!reach(stack.top, 7.1, cabinet, false) && reach(stack.top, 7.1, cabinet, true), 'the cabinet needs the boots')
assert.ok(!reach(chest.top, -4.6, plank, false) && reach(chest.top, -4.6, plank, true), 'the plank needs the boots')
assert.ok(reach(0, 7.6, stack, true), 'he can get out of the gap beside the cabinet')

console.log('gizmo-game: ok')
