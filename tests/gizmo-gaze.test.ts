import assert from 'node:assert/strict'
import { headAngles, textEndX } from '../src/lib/gizmoGaze'

const head = { x: 200, y: 200 }

assert.deepEqual(headAngles(head, head, 400), { yaw: 0, pitch: 0 }, 'looks straight ahead at its own position')
assert.ok(headAngles(head, { x: 500, y: 200 }, 400).yaw > 0, 'target to the right turns the head to positive yaw')
assert.ok(headAngles(head, { x: 200, y: 400 }, 400).pitch > 0, 'target below tips the head down')
const far = headAngles(head, { x: 90_000, y: -90_000 }, 400)
assert.deepEqual(far, { yaw: 0.95, pitch: -0.26 }, 'extreme targets stop at the neck limits')
assert.equal(headAngles(head, { x: 200, y: 90_000 }, 400).pitch, 0.09, 'looking down stops before the collar')

const field = { left: 100, right: 400 }
assert.equal(textEndX(field, 12, 12, 0), 112, 'an empty field starts at the left padding')
assert.ok(textEndX(field, 12, 12, 80) > textEndX(field, 12, 12, 40), 'the gaze advances while typing')
assert.equal(textEndX(field, 12, 12, 900), 388, 'long text never leaves the field')

console.log('gizmo-gaze: ok')
