/** Side-view movement for Gizmo, in model units: he is 1.6 tall and stands on y = 0. */
export type Platform = { left: number; right: number; top: number; solid: boolean }
export type GizmoBody = {
  x: number; y: number; vx: number; vy: number
  grounded: boolean; gliding: boolean; fuel: number; thrust: number
  /** Jump is still held down, so he keeps rising to the full height. */
  held: boolean
  /** Seconds left to still jump after leaving an edge, and to still honour a press made just before landing. */
  grace: number; buffered: number
}

/** Call `step` with this fixed step, so the feel does not change with the screen's refresh rate. */
export const STEP = 1 / 120
export const WORLD = { left: -9.9, right: 9.9 }
export const HALF_WIDTH = 0.2
export const MAX_SPEED = 2.7
export const GLIDE_SECONDS = 1.5

const ACCELERATION = 17
const BRAKING = 21
const AIR_ACCELERATION = 9
const AIR_DRAG = 5
const RISE_GRAVITY = 15
const FALL_GRAVITY = 23
const CUT_GRAVITY = 38
const JUMP_SPEED = 6.45
const TERMINAL_SPEED = 11
const BOOT_FORCE = 40
const BOOT_RISE = 1
const BOOT_SPOOL = 0.16
const GRACE_SECONDS = 0.1
const BUFFER_SECONDS = 0.12

// Same measurements as the desk modelled in Blender. The cabinet and the plank sit higher than a plain jump reaches.
export const PLATFORMS: Platform[] = [
  { left: 2.1, right: 4.5, top: 0.55, solid: true },
  { left: 5.05, right: 7.25, top: 1.5, solid: true },
  { left: 7.95, right: 10.35, top: 3.1, solid: true },
  { left: -4.72, right: -2.58, top: 0.8, solid: true },
  { left: -9.4, right: -5.9, top: 2.25, solid: false },
]

export const newBody = (): GizmoBody => ({ x: 0, y: 0, vx: 0, vy: 0, grounded: true, gliding: false, fuel: GLIDE_SECONDS, thrust: 0, held: false, grace: GRACE_SECONDS, buffered: 0 })

const over = (x: number, p: Platform) => x > p.left - HALF_WIDTH && x < p.right + HALF_WIDTH

/** Highest surface at or below `y` for this x. */
export function floorBelow(x: number, y: number) {
  return Math.max(0, ...PLATFORMS.filter(p => over(x, p) && p.top <= y + 1e-6).map(p => p.top))
}

const jump = (body: GizmoBody): GizmoBody => ({ ...body, vy: JUMP_SPEED, grounded: false, grace: 0, buffered: 0 })

/** One press jumps from the ground; in the air it switches the rocket boots on or off. */
export function press(body: GizmoBody): GizmoBody {
  const next = { ...body, held: true }
  if (body.grounded || body.grace > 0) return jump(next)
  if (!body.gliding && (body.fuel <= 0 || (body.vy < 0 && body.y - floorBelow(body.x, body.y) < 0.35))) return { ...next, buffered: BUFFER_SECONDS }
  return { ...next, gliding: !body.gliding }
}

export const release = (body: GizmoBody): GizmoBody => ({ ...body, held: false })

const approach = (value: number, target: number, amount: number) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount)

function walk(body: GizmoBody, direction: number, seconds: number) {
  const target = direction * MAX_SPEED
  if (body.grounded) return approach(body.vx, target, (direction && direction * body.vx >= 0 ? ACCELERATION : BRAKING) * seconds)
  return approach(body.vx, target, (direction ? AIR_ACCELERATION : AIR_DRAG) * seconds)
}

/** Books, chest and cabinet stop him from the side; the plank only holds him from above. */
function slide(body: GizmoBody, vx: number, seconds: number) {
  const x = body.x + vx * seconds
  const wall = PLATFORMS.find(p => p.solid && over(x, p) && body.y < p.top - 1e-6)
  const wanted = wall ? (body.x < (wall.left + wall.right) / 2 ? wall.left - HALF_WIDTH : wall.right + HALF_WIDTH) : x
  const stopped = Math.max(WORLD.left, Math.min(WORLD.right, wanted))
  return { x: stopped, vx: stopped === x ? vx : 0 }
}

export function step(body: GizmoBody, direction: number, seconds: number): GizmoBody {
  const { x, vx } = slide(body, walk(body, direction, seconds), seconds)
  const fuel = body.gliding ? Math.max(0, body.fuel - seconds) : body.fuel
  const gliding = body.gliding && fuel > 0
  const thrust = approach(body.thrust, gliding ? 1 : 0, seconds / BOOT_SPOOL)
  const buffered = Math.max(0, body.buffered - seconds)

  const gravity = body.vy <= 0 || body.gliding ? FALL_GRAVITY : body.held ? RISE_GRAVITY : CUT_GRAVITY
  let vy = Math.max(-TERMINAL_SPEED, body.vy - (body.gliding && body.vy > 0 ? RISE_GRAVITY : gravity) * seconds)
  // The boots push him up to a slow climb that fades with the last of the fuel. They never cut a rising jump short.
  const climb = BOOT_RISE * Math.min(1, fuel / 0.5) - 0.5 * (1 - Math.min(1, fuel / 0.5))
  if (thrust > 0 && vy < climb) vy = Math.min(climb, vy + BOOT_FORCE * thrust * seconds)

  const y = body.y + vy * seconds
  const floor = floorBelow(x, body.y)
  const next = { ...body, x, vx, fuel, thrust, buffered }
  if (vy <= 0 && y <= floor) {
    const landed: GizmoBody = { ...next, y: floor, vy: 0, grounded: true, gliding: false, fuel: GLIDE_SECONDS, grace: GRACE_SECONDS }
    return buffered > 0 ? jump(landed) : landed
  }
  return { ...next, y, vy, grounded: false, gliding, grace: Math.max(0, body.grace - seconds) }
}
