import * as THREE from 'three'

const RADIUS = 0.042
// Lid angles: tucked under the brow, and all the way down.
const OPEN = -0.62
const SHUT = 1.35

/** A cap of a sphere that faces forward, sitting just above the lens. */
function cap(lift: number, angle: number) {
  return new THREE.SphereGeometry(RADIUS * lift, 28, 10, 0, Math.PI * 2, 0, angle).rotateX(Math.PI / 2)
}

/** The model's eyes are plain lenses. This adds the iris, pupil, glint and lids of the character sheets. */
export function openEyes(lenses: THREE.Object3D[], brass: THREE.Material) {
  const iris = new THREE.MeshStandardMaterial({ color: 0x34570c, roughness: 0.15, emissive: 0x16280a })
  const pupil = new THREE.MeshStandardMaterial({ color: 0x050805, roughness: 0.08 })
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const shapes = { iris: cap(1.012, 0.6), pupil: cap(1.022, 0.33), glint: cap(1.034, 0.1), lid: new THREE.SphereGeometry(RADIUS * 1.06, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2) }
  const lidMetal = brass.clone()
  lidMetal.side = THREE.DoubleSide
  const eyes = lenses.map(lens => {
    const gaze = new THREE.Group()
    gaze.rotation.order = 'YXZ'
    gaze.add(new THREE.Mesh(shapes.iris, iris), new THREE.Mesh(shapes.pupil, pupil))
    const shine = new THREE.Mesh(shapes.glint, glint)
    shine.rotation.set(-0.24, 0.2, 0)
    gaze.add(shine)
    const lid = new THREE.Mesh(shapes.lid, lidMetal)
    lid.rotation.x = OPEN
    lens.add(gaze, lid)
    return { gaze, lid, outward: Math.sign(lens.position.x) * 0.2 }
  })
  let yaw = 0, pitch = 0, lid = OPEN, blinkAt = performance.now() + 1800
  return {
    /** `toYaw` and `toPitch` add to where the head already points; `shut` keeps the lids down. */
    update(now: number, seconds: number, toYaw: number, toPitch: number, shut: boolean, calm: boolean) {
      if (now > blinkAt + 130) blinkAt = now + 2200 + Math.random() * 3200
      const wanted = shut || (!calm && now > blinkAt) ? SHUT : OPEN
      const ease = (from: number, to: number, speed: number) => calm ? to : THREE.MathUtils.damp(from, to, speed, seconds)
      lid = ease(lid, wanted, 34); yaw = ease(yaw, toYaw, 20); pitch = ease(pitch, toPitch, 20)
      for (const eye of eyes) { eye.gaze.rotation.set(pitch, yaw + eye.outward, 0); eye.lid.rotation.x = lid }
    },
    dispose() { iris.dispose(); pupil.dispose(); glint.dispose(); lidMetal.dispose() },
  }
}
