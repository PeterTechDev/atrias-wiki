// Limits in radians. Past the pitch limits the head cuts into the collar.
const MAX_YAW = 0.95
const MAX_UP = 0.26
const MAX_DOWN = 0.09

type Point = { x: number; y: number }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Head rotation that looks from `head` towards `target`, both in screen pixels. `depth` is how far the viewer plane sits from the face, in pixels. */
export function headAngles(head: Point, target: Point, depth: number) {
  return {
    yaw: clamp(Math.atan2(target.x - head.x, depth), -MAX_YAW, MAX_YAW),
    pitch: clamp(Math.atan2(target.y - head.y, depth), -MAX_UP, MAX_DOWN),
  }
}

/** Where the text ends inside a field. Email inputs do not expose their caret, so the text width stands in for it. */
export function textEndX(field: { left: number; right: number }, paddingLeft: number, paddingRight: number, textWidth: number) {
  return Math.min(field.left + paddingLeft + textWidth, field.right - paddingRight)
}
