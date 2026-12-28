/** Side-view movement for Gizmo, in model units: he is 1.6 tall and stands on y = 0. */
export type Platform = { left: number; right: number; top: number }
export type GizmoBody = { x: number; y: number; vy: number; grounded: boolean; gliding: boolean; fuel: number }

export const WORLD = { left: -13, right: 13 }
export const GLIDE_SECONDS = 1.4
const WALK_SPEED = 3
const JUMP_SPEED = 6.2
const GRAVITY = 14
const GLIDE_LIFT = 0.7

// The outer two need the boots: they sit higher than a plain jump reaches from the step before them.
export const PLATFORMS: Platform[] = [
  { left: 2.6, right: 4.6, top: 0.9 },
  { left: 5.7, right: 7.5, top: 1.9 },
  { left: 9, right: 11.6, top: 3.6 },
  { left: -5.2, right: -3.2, top: 1 },
  { left: -10, right: -7, top: 2.7 },
]

export const newBody = (): GizmoBody => ({ x: 0, y: 0, vy: 0, grounded: true, gliding: false, fuel: GLIDE_SECONDS })

/** Highest surface at or below `y` for this x. */
export function floorBelow(x: number, y: number) {
  return Math.max(0, ...PLATFORMS.filter(p => x >= p.left && x <= p.right && p.top <= y + 1e-6).map(p => p.top))
}

/** One press jumps from the ground; in the air it switches the rocket boots on or off. */
export function press(body: GizmoBody): GizmoBody {
  if (body.grounded) return { ...body, vy: JUMP_SPEED, grounded: false }
  return { ...body, gliding: !body.gliding && body.fuel > 0 }
}

export function step(body: GizmoBody, direction: number, seconds: number): GizmoBody {
  const x = Math.max(WORLD.left, Math.min(WORLD.right, body.x + direction * WALK_SPEED * seconds))
  const fuel = body.gliding ? Math.max(0, body.fuel - seconds) : body.fuel
  const gliding = body.gliding && fuel > 0
  // The boots never cut a rising jump short; they take over once it slows to their own lift.
  const vy = gliding ? Math.max(GLIDE_LIFT, body.vy - GRAVITY * seconds) : body.vy - GRAVITY * seconds
  const y = body.y + vy * seconds
  // Platforms are solid from above only, so he can jump up through them.
  const floor = floorBelow(x, body.y)
  if (vy <= 0 && y <= floor) return { x, y: floor, vy: 0, grounded: true, gliding: false, fuel: GLIDE_SECONDS }
  return { x, y, vy, grounded: false, gliding, fuel }
}
