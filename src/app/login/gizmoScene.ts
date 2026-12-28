import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { headAngles } from '@/lib/gizmoGaze'
import { GLIDE_SECONDS, WORLD, floorBelow, newBody, press, step } from '@/lib/gizmoGame'
import { createGizmoWorld } from './gizmoWorld'

export type GizmoMood = 'idle' | 'error' | 'success'

const MODEL_URL = '/models/gizmo.glb'
// Joint nodes inside the GLB. Each one has its origin at the joint.
const JOINTS = { head: 'head', armL: 'arm_l', armR: 'arm_r', forearmL: 'forearm_l', forearmR: 'forearm_r', legL: 'leg_l', legR: 'leg_r', shinL: 'shin_l', shinR: 'shin_r' } as const
type Joint = keyof typeof JOINTS
type Pose = Record<Joint, [x: number, y: number, z: number]>

const SHAKE_SECONDS = 0.8
// How long the wide view stays after the last move before returning to the close-up.
const PLAY_SECONDS = 5
// The skirt is rigid, so the legs stop at the limits the model was exported with.
const HIP = 0.14
const KNEE = 0.35
const rest = () => Object.fromEntries(Object.keys(JOINTS).map(joint => [joint, [0, 0, 0]])) as Pose

function createJets(shins: THREE.Object3D[]) {
  const geometry = new THREE.ConeGeometry(0.085, 0.95, 14, 1, true).rotateX(Math.PI).translate(0, -0.475, 0)
  const flame = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })
  const outer = flame(0x2fe6c8, 0.6), core = flame(0xeafff6, 0.85)
  const light = new THREE.PointLight(0x4fe0cb, 0, 5)
  const jets = shins.map((shin, i) => {
    const jet = new THREE.Group()
    jet.position.set(i ? -0.02 : 0.02, -0.415, 0.045)
    const inner = new THREE.Mesh(geometry, core)
    inner.scale.set(0.5, 0.55, 0.5)
    jet.add(new THREE.Mesh(geometry, outer), inner)
    jet.visible = false
    shin.add(jet)
    return jet
  })
  return {
    light,
    /** `power` runs from 0 (off) to 1 (full boots). */
    update(power: number, flicker: number) {
      for (const jet of jets) { jet.visible = power > 0; jet.scale.set(1, (0.45 + 0.55 * power) * flicker, 1) }
      light.intensity = power > 0 ? 6 * flicker : 0
    },
    dispose() { geometry.dispose(); outer.dispose(); core.dispose() },
  }
}

function shadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  const blob = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
  blob.addColorStop(0, '#000000b0'); blob.addColorStop(1, '#00000000')
  ctx.fillStyle = blob; ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

export async function createGizmoScene(host: HTMLDivElement, onLost: () => void) {
  const { scene: model } = await new GLTFLoader().loadAsync(MODEL_URL)
  const joints = {} as Record<Joint, THREE.Object3D>
  for (const joint of Object.keys(JOINTS) as Joint[]) {
    const node = model.getObjectByName(JOINTS[joint])
    if (!node) throw new Error(`Gizmo model has no "${JOINTS[joint]}" node`)
    joints[joint] = node
  }
  joints.head.rotation.order = 'YXZ'
  model.rotation.order = 'YXZ'
  for (const flask of ['flask_green', 'flask_red']) model.getObjectByName(flask)?.removeFromParent()
  // The export only carries flat colours, so metal and glow are set here.
  const eyes: THREE.MeshStandardMaterial[] = []
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    for (const material of [node.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      if (material.name === 'brass') { material.metalness = 0.65; material.roughness = 0.34 }
      if (material.name === 'gem_teal') { material.emissive.copy(material.color); material.emissiveIntensity = 0.5 }
      if (material.name === 'eye_glow') { material.emissive.copy(material.color); eyes.push(material) }
    }
  })

  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const environment = new RoomEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environmentMap = pmrem.fromScene(environment)
  scene.environment = environmentMap.texture
  scene.environmentIntensity = 0.45
  environment.dispose(); pmrem.dispose()
  const key = new THREE.DirectionalLight(0xffefd1, 1.7)
  key.position.set(-2, 3, 4)
  const rim = new THREE.DirectionalLight(0x7fd8d0, 1.4)
  rim.position.set(3, 2, -3)
  scene.add(key, rim, model)
  const disposeWorld = createGizmoWorld(scene)
  const jets = createJets([joints.shinL, joints.shinR])
  scene.add(jets.light)
  const shadowMap = shadowTexture()
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 90)

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let target: { x: number; y: number } | null = null
  let covering = false
  let mood: GizmoMood = 'idle'
  let moodAt = 0
  let body = newBody()
  let direction = 0
  let facing = 0
  let gait = 0
  let expanded = false
  let playedAt = -Infinity
  let frame = 0
  let last = performance.now()
  const current = rest()
  const headWorld = new THREE.Vector3()
  const view = { x: 0, y: 0, height: 0 }

  function desiredPose(now: number): Pose {
    const pose = rest()
    if (!body.grounded) {
      const swing = body.gliding ? 0.35 : 0.8
      pose.armL = [body.gliding ? 0.3 : -0.3, 0, swing]; pose.armR = [body.gliding ? 0.3 : -0.3, 0, -swing]
      pose.forearmL = [-0.35, 0, 0]; pose.forearmR = [-0.35, 0, 0]
      pose.legL = [body.gliding ? HIP : -HIP, 0, 0]; pose.legR = [HIP, 0, 0]
      pose.shinL = [KNEE, 0, 0]; pose.shinR = [KNEE, 0, 0]
      return pose
    }
    if (direction) {
      const stride = Math.sin(gait)
      pose.legL = [-HIP * stride, 0, 0]; pose.legR = [HIP * stride, 0, 0]
      pose.shinL = [KNEE * Math.max(0, -Math.cos(gait)), 0, 0]; pose.shinR = [KNEE * Math.max(0, Math.cos(gait)), 0, 0]
      pose.armL = [0.55 * stride, 0, 0.08]; pose.armR = [-0.55 * stride, 0, -0.08]
      pose.forearmL = [-0.6, 0, 0]; pose.forearmR = [-0.6, 0, 0]
      return pose
    }
    if (covering) {
      pose.armL = [-1.92, -0.17, -0.7]; pose.armR = [-1.92, 0.17, 0.7]
      pose.forearmL = [-1.5, 0, 0]; pose.forearmR = [-1.5, 0, 0]
      return pose
    }
    if (target) {
      joints.head.getWorldPosition(headWorld).project(camera)
      const box = host.getBoundingClientRect()
      const head = { x: box.left + (headWorld.x + 1) / 2 * box.width, y: box.top + (1 - headWorld.y) / 2 * box.height }
      const { yaw, pitch } = headAngles(head, target, Math.max(320, window.innerWidth * 0.3))
      pose.head = [pitch, yaw, 0]
    }
    if (mood === 'success') {
      pose.head = [-0.15, 0, 0.12]
      pose.armL = [-2.6, 0, 0]; pose.armR = [-2.6, 0, 0]
      pose.forearmL = [-0.4, 0, 0]; pose.forearmR = [-0.4, 0, 0]
    }
    if (reducedMotion.matches) return pose
    const seconds = (now - moodAt) / 1000
    if (mood === 'error' && seconds < SHAKE_SECONDS) pose.head = [0, Math.sin(seconds / SHAKE_SECONDS * Math.PI * 5) * 0.45, 0]
    return pose
  }

  function frameCamera(now: number, delta: number, snap: boolean) {
    if (direction || !body.grounded) playedAt = now
    const playing = expanded || reducedMotion.matches || now - playedAt < PLAY_SECONDS * 1000
    // Narrow screens pull back until there is room to see where he is going.
    const height = playing ? Math.max(expanded ? 6 : 4.4, 4.6 / camera.aspect) : Math.max(2.3, 1.5 / camera.aspect)
    const reach = Math.max(0, WORLD.right + 1 - height * camera.aspect / 2)
    const wanted = { x: playing ? THREE.MathUtils.clamp(body.x, -reach, reach) : body.x, y: height * 0.36 + body.y * (playing ? 0.75 : 1), height }
    for (const axis of ['x', 'y', 'height'] as const) view[axis] = snap ? wanted[axis] : THREE.MathUtils.damp(view[axis], wanted[axis], axis === 'height' ? 3 : 5, delta)
    camera.position.set(view.x, view.y + view.height * 0.06, view.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.lookAt(view.x, view.y, 0)
  }

  function tick(now: number) {
    // The first frame can carry a timestamp from before the scene existed.
    const delta = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05)
    last = now
    const calm = reducedMotion.matches
    const ease = (from: number, to: number, speed: number) => calm ? to : THREE.MathUtils.damp(from, to, speed, delta)
    body = step(body, direction, delta)
    if (direction && body.grounded) gait += delta * 13
    if (direction) facing = direction
    else if (body.grounded) facing = 0

    const pose = desiredPose(now)
    const speed = direction ? 18 : mood === 'error' ? 22 : 9
    for (const joint of Object.keys(JOINTS) as Joint[]) {
      for (const axis of [0, 1, 2]) current[joint][axis] = ease(current[joint][axis], pose[joint][axis], speed)
      const [x, y, z] = current[joint]
      joints[joint].rotation.set(x, y, z, joints[joint].rotation.order)
    }
    // His hands only hide part of each eye, so the lenses go dark while he is not looking.
    const eyesShut = covering && body.grounded && !direction
    for (const eye of eyes) eye.emissiveIntensity = ease(eye.emissiveIntensity, eyesShut ? 0 : 0.5, 9)

    const bob = direction && body.grounded && !calm ? Math.abs(Math.sin(gait)) * 0.035 : 0
    model.position.set(body.x, body.y + bob, 0)
    model.rotation.y = ease(model.rotation.y, facing * 1.2, 11)
    model.rotation.x = ease(model.rotation.x, body.gliding ? 0.2 : direction ? 0.06 : 0, 8)
    model.rotation.z = calm || direction || !body.grounded ? 0 : Math.sin(now / 1700) * 0.008

    const flicker = calm ? 1 : 0.85 + Math.sin(now / 23) * 0.1 + Math.sin(now / 11) * 0.05
    jets.update(body.gliding ? body.fuel / GLIDE_SECONDS : 0, flicker)
    jets.light.position.set(body.x, body.y - 0.2, 0.6)
    const floor = floorBelow(body.x, body.y)
    shadow.position.set(body.x, floor + 0.035, 0.05)
    shadow.scale.setScalar(Math.max(0.35, 1 - (body.y - floor) * 0.22))

    frameCamera(now, delta, calm || view.height === 0)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(tick)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  const contextLost = () => { cancelAnimationFrame(frame); onLost() }
  renderer.domElement.addEventListener('webglcontextlost', contextLost)
  frame = requestAnimationFrame(tick)

  return {
    lookAt(point: { x: number; y: number } | null) { target = point },
    setCovering(value: boolean) { covering = value },
    setMood(next: GizmoMood) { mood = next; moodAt = performance.now() },
    walk(next: number) { direction = next },
    jump() { body = press(body) },
    setExpanded(value: boolean) { expanded = value },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
      jets.dispose()
      disposeWorld()
      shadow.geometry.dispose(); shadow.material.dispose(); shadowMap.dispose()
      model.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.geometry.dispose()
        for (const material of [node.material].flat()) material.dispose()
      })
      environmentMap.dispose()
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove()
    },
  }
}
