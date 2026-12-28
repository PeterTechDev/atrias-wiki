import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { PLATFORMS, STEP, WORLD, type GizmoBody } from '@/lib/gizmoGame'

const ASSETS = '/models/desk/'
// The baked images hold the scene's light divided by this, so highlights survive in 8 bits.
const BAKED_RANGE = 2
// Same direction and strength as the sun in the Blender scene the desk was baked in.
export const SUN = new THREE.Vector3(0.78, 0.72, 0.42).normalize()
const LANE = 1.35

type Loose = { mesh: THREE.Object3D; body: CANNON.Body; home: CANNON.Vec3; turn: CANNON.Quaternion }

/** The desk: baked scenery, plus a few loose things he can kick, land on and blow away. */
export async function createGizmoWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, flasks: { green: THREE.Object3D; red: THREE.Object3D }) {
  const textures = new THREE.TextureLoader()
  const texture = (name: string) => textures.loadAsync(`${ASSETS}${name}.webp`)
  const [{ scene: desk }, plate, deskMap, propsMap, sky] = await Promise.all([
    new GLTFLoader().loadAsync(`${ASSETS}desk.glb`),
    texture('plate'), texture('desk'), texture('props'),
    new HDRLoader().loadAsync(`${ASSETS}desk.hdr`),
  ])

  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromEquirectangular(sky)
  scene.environment = environment.texture
  sky.dispose(); pmrem.dispose()

  const owned: { dispose(): void }[] = [environment, plate, deskMap, propsMap]
  const own = <T extends { dispose(): void }>(item: T) => { owned.push(item); return item }
  const baked = (map: THREE.Texture) => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    const material = own(new THREE.MeshBasicMaterial({ map }))
    material.color.setScalar(BAKED_RANGE)
    return material
  }
  // glTF counts texture rows from the top.
  deskMap.flipY = propsMap.flipY = false

  const world = new THREE.Group()
  scene.add(world)
  const mesh = (name: string) => {
    const node = desk.getObjectByName(name)
    if (!(node instanceof THREE.Mesh)) throw new Error(`Desk model has no "${name}"`)
    return node as THREE.Mesh
  }
  // The baked light already holds the scenery's own shadows; a second skin only catches what moves.
  const catcher = own(new THREE.ShadowMaterial({ color: 0x1c0f0a, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  for (const [name, map] of [['desk_top', deskMap], ['props', propsMap]] as const) {
    const part = mesh(name)
    ;(part.material as THREE.Material).dispose()
    part.material = baked(map)
    own(part.geometry)
    const skin = new THREE.Mesh(part.geometry, catcher)
    skin.receiveShadow = true
    world.add(part, skin)
  }
  // Window and far end of the desk, rendered out of focus for a plane this far behind his path.
  const backdrop = new THREE.Mesh(own(new THREE.PlaneGeometry(32, 13)), baked(plate))
  backdrop.position.set(0, 4.2, -7)
  world.add(backdrop)

  // ---- loose things ----
  const physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0), allowSleep: true })
  const surface = new CANNON.Material('desk')
  physics.addContactMaterial(new CANNON.ContactMaterial(surface, surface, { friction: 0.35, restitution: 0.32 }))
  const fixed = (shape: CANNON.Shape, x: number, y: number, z: number) => physics.addBody(new CANNON.Body({ mass: 0, material: surface, shape, position: new CANNON.Vec3(x, y, z) }))
  fixed(new CANNON.Box(new CANNON.Vec3(14, 1, 6)), 0, -1, 0)
  for (const { left, right, top, solid } of PLATFORMS) {
    const half = solid ? top / 2 : 0.065
    fixed(new CANNON.Box(new CANNON.Vec3((right - left) / 2, half, 1)), (left + right) / 2, top - half, 0)
  }
  // Unseen edges keep everything within reach of his path.
  for (const side of [-1, 1]) {
    fixed(new CANNON.Box(new CANNON.Vec3(14, 6, 0.5)), 0, 6, side * (LANE + 0.5))
    fixed(new CANNON.Box(new CANNON.Vec3(0.5, 6, 6)), side * (WORLD.right + 1.1), 6, 0)
  }

  const loose: Loose[] = []
  function drop(object: THREE.Object3D, shapes: [CANNON.Shape, CANNON.Vec3?][], mass: number, at: [number, number, number], turn: [number, number, number]) {
    const body = new CANNON.Body({ mass, material: surface, position: new CANNON.Vec3(...at), linearDamping: 0.12, angularDamping: 0.25, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.5 })
    for (const [shape, offset] of shapes) body.addShape(shape, offset)
    body.quaternion.setFromEuler(...turn)
    physics.addBody(body)
    object.traverse(node => { node.castShadow = true; node.receiveShadow = true })
    world.add(object)
    loose.push({ mesh: object, body, home: body.position.clone(), turn: body.quaternion.clone() })
  }

  const die = desk.getObjectByName('die'), d20 = desk.getObjectByName('d20'), pencil = desk.getObjectByName('pencil')
  if (!die || !d20 || !pencil) throw new Error('Desk model is missing its loose props')
  const cube = () => new CANNON.Box(new CANNON.Vec3(0.17, 0.17, 0.17))
  drop(die, [[cube()]], 0.5, [1.1, 0.17, 0.12], [0, 0.4, 0])
  drop(die.clone(), [[cube()]], 0.5, [3.2, 0.72, 0.1], [Math.PI / 2, 0.9, 0])
  drop(die.clone(), [[cube()]], 0.5, [-3.9, 0.97, 0.25], [0, 0.2, Math.PI / 2])
  // A sphere rolls like a twenty-sided die does and is far steadier than its exact hull.
  drop(d20, [[new CANNON.Sphere(0.21)]], 0.6, [-1.15, 0.21, 0.15], [0.3, 0.2, 0])
  drop(pencil, [[new CANNON.Cylinder(0.075, 0.075, 2.3, 6)]], 0.35, [0.1, 0.08, 1.0], [0, 0.16, -Math.PI / 2])
  // The flasks stand on their own origin; the body's origin sits at their middle.
  const standing = (flask: THREE.Object3D) => { const holder = new THREE.Group(); flask.position.set(0, -0.1, 0); flask.scale.setScalar(1.5); holder.add(flask); return holder }
  const bottle = (): [CANNON.Shape, CANNON.Vec3][] => [[new CANNON.Cylinder(0.07, 0.105, 0.2, 10), new CANNON.Vec3(0, 0, 0)], [new CANNON.Cylinder(0.035, 0.045, 0.11, 8), new CANNON.Vec3(0, 0.155, 0)]]
  drop(standing(flasks.green), bottle(), 0.3, [-1.75, 0.1, 0.2], [0, 0, 0])
  drop(standing(flasks.red), bottle(), 0.3, [6.3, 1.61, 0.15], [0, 0, 0])

  // He is not simulated: he follows his own movement rules and shoves whatever is in the way.
  const pusher = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: surface })
  for (const y of [0.2, 0.5, 0.8, 1.1, 1.4]) pusher.addShape(new CANNON.Sphere(0.19), new CANNON.Vec3(0, y, 0))
  physics.addBody(pusher)

  return {
    /** One fixed step. `landing` is the speed he hit the ground with, or 0. */
    step(gizmo: GizmoBody, landing: number) {
      pusher.position.set(gizmo.x, gizmo.y + 0.02, 0)
      pusher.velocity.set(gizmo.vx, gizmo.grounded ? 0 : gizmo.vy, 0)
      for (const { body, home, turn } of loose) {
        const dx = body.position.x - gizmo.x, dy = gizmo.y - body.position.y
        const near = Math.abs(dx) < 1.3
        if (near && Math.abs(gizmo.vx) + Math.abs(gizmo.vy) > 0.05) body.wakeUp()
        // Boot exhaust sweeps things aside; a hard landing makes them hop.
        if (near && gizmo.thrust > 0 && dy > -0.1 && dy < 2) {
          const push = gizmo.thrust * body.mass * 26 * (1 - Math.abs(dx) / 1.3) * (1 - Math.max(0, dy) / 2)
          body.applyForce(new CANNON.Vec3(Math.sign(dx || 1) * push, push * 0.25, (body.position.z || 0.1) * push * 0.5), new CANNON.Vec3(0, 0.05, 0))
        }
        if (near && landing > 4 && Math.abs(dy) < 0.4) body.applyImpulse(new CANNON.Vec3(Math.sign(dx) * 0.3 * body.mass, landing * 0.22 * body.mass, 0), new CANNON.Vec3(0.04, 0, 0.03))
        if (body.position.y < -1 || Math.abs(body.position.x) > 12 || !Number.isFinite(body.position.x)) {
          body.position.copy(home); body.quaternion.copy(turn); body.velocity.setZero(); body.angularVelocity.setZero()
        }
      }
      physics.step(STEP)
    },
    sync() {
      for (const { mesh: object, body } of loose) { object.position.copy(body.position); object.quaternion.copy(body.quaternion) }
    },
    dispose() {
      world.removeFromParent()
      for (const { mesh: object } of loose) object.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.geometry.dispose()
        for (const material of [node.material].flat()) material.dispose()
      })
      for (const item of owned) item.dispose()
    },
  }
}
