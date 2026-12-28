import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { headAngles } from '@/lib/gizmoGaze'
import { MAX_SPEED, STEP, WORLD, floorBelow, newBody, press, release, step } from '@/lib/gizmoGame'
import { hangCoat } from './gizmoCoat'
import { openEyes } from './gizmoEyes'
import { createBoots } from './gizmoSparks'
import { SUN, createGizmoWorld } from './gizmoWorld'

export type GizmoMood = 'idle' | 'error' | 'success'

const MODEL_URL = '/models/gizmo.glb'
// Joint nodes inside the GLB. Each one has its origin at the joint.
const JOINTS = { head: 'head', armL: 'arm_l', armR: 'arm_r', forearmL: 'forearm_l', forearmR: 'forearm_r', legL: 'leg_l', legR: 'leg_r', shinL: 'shin_l', shinR: 'shin_r' } as const
type Joint = keyof typeof JOINTS
type Pose = Record<Joint, [x: number, y: number, z: number]>

const SHAKE_SECONDS = 0.8
// The face stays close for a moment after a wrong password, so the head shake is seen.
const ERROR_CLOSE_SECONDS = 2.5
// How long the wide view stays after the last move.
const PLAY_SECONDS = 4
const FACE_HEIGHT = 1.45
const STRIDE = 0.44
const KNEE = 0.95
// Ground covered by one full cycle of both legs, so the feet do not skate.
const CYCLE = 4 * 0.8 * Math.sin(STRIDE)
const FOCUS_LAYER = 1

const rest = () => Object.fromEntries(Object.keys(JOINTS).map(joint => [joint, [0, 0, 0]])) as Pose

class Spring {
  value = 0
  velocity = 0
  constructor(private stiffness: number, private damping: number) {}
  to(target: number, seconds: number) {
    this.velocity += ((target - this.value) * this.stiffness - this.velocity * this.damping) * seconds
    this.value += this.velocity * seconds
    return this.value
  }
}

/** Height of the lowest point of a boot above the hip, for these joint angles. */
function soleHeight(hip: number, knee: number) {
  const y = -0.385 * Math.cos(hip) + 0.01 * -Math.sin(hip)
  const turn = hip + knee
  return Math.min(...[-0.06, 0.16].map(toe => y - 0.415 * Math.cos(turn) - toe * Math.sin(turn)))
}

/** Fills the view with the scenery out of focus, for the close-up. */
function createSoftBackdrop() {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const material = new THREE.ShaderMaterial({
    uniforms: { picture: { value: target.texture }, spread: { value: 0 }, aspect: { value: 1 } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D picture; uniform float spread; uniform float aspect; varying vec2 vUv;
      void main() {
        vec3 sum = vec3(0.0); float total = 0.0;
        for (int i = 0; i < 56; i++) {
          float r = sqrt((float(i) + 0.5) / 56.0), a = float(i) * 2.39996;
          vec3 c = texture2D(picture, vUv + vec2(cos(a) / aspect, sin(a)) * r * spread).rgb;
          float w = 1.0 + dot(c, vec3(0.4));
          sum += c * w; total += w;
        }
        gl_FragColor = vec4(sum / total, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene().add(quad)
  return {
    target, scene,
    set(spread: number, aspect: number) { material.uniforms.spread.value = spread; material.uniforms.aspect.value = aspect },
    dispose() { target.dispose(); material.dispose(); quad.geometry.dispose() },
  }
}

export async function createGizmoScene(host: HTMLDivElement, onLost: () => void) {
  const { scene: model } = await new GLTFLoader().loadAsync(MODEL_URL)
  const part = (name: string) => {
    const node = model.getObjectByName(name)
    if (!node) throw new Error(`Gizmo model has no "${name}" node`)
    return node
  }
  const joints = Object.fromEntries(Object.entries(JOINTS).map(([joint, name]) => [joint, part(name)])) as Record<Joint, THREE.Object3D>
  joints.head.rotation.order = 'YXZ'
  model.rotation.order = 'YXZ'
  const flasks = { green: part('flask_green'), red: part('flask_red') }
  flasks.green.removeFromParent(); flasks.red.removeFromParent()
  const coat = hangCoat(model)
  // The export only carries flat colours, so metal and glow are set here.
  const lenses: THREE.MeshStandardMaterial[] = []
  let brass: THREE.Material | null = null
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    node.castShadow = node.receiveShadow = true
    for (const material of [node.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      if (material.name === 'brass') { brass = material; material.metalness = 0.7; material.roughness = 0.34 }
      if (material.name === 'gem_teal') { material.emissive.copy(material.color); material.emissiveIntensity = 0.5 }
      if (material.name === 'eye_glow') { material.emissive.copy(material.color); material.roughness = 0.12; lenses.push(material) }
    }
  })
  if (!brass) throw new Error('Gizmo model has no "brass" material')
  const eyes = openEyes([part('eye_l'), part('eye_r')], brass)

  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.autoClear = false
  renderer.domElement.setAttribute('aria-hidden', 'true')

  const scene = new THREE.Scene()
  let world: Awaited<ReturnType<typeof createGizmoWorld>>
  try { world = await createGizmoWorld(scene, renderer, flasks) } catch (error) { renderer.dispose(); renderer.forceContextLoss(); throw error }
  host.appendChild(renderer.domElement)
  const sun = new THREE.DirectionalLight(0xffd8a6, 5.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 2.5
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 24 })
  scene.add(sun, sun.target, model)
  const boots = createBoots(scene, [joints.shinL, joints.shinR])
  // He and the lights are also on their own layer, so the close-up can draw him over blurred scenery.
  model.traverse(node => node.layers.set(FOCUS_LAYER))
  sun.layers.enable(FOCUS_LAYER)
  const soft = createSoftBackdrop()
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60)

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let target: { x: number; y: number } | null = null
  let covering = false
  let close = false
  let mood: GizmoMood = 'idle'
  let moodAt = -Infinity
  let body = newBody()
  let direction = 0
  let facing = 0
  let stoppedAt = -Infinity
  let gait = 0
  let expanded = false
  let playedAt = -Infinity
  let frame = 0
  let last = performance.now()
  let spare = 0
  const current = rest()
  const headWorld = new THREE.Vector3()
  const view = { x: 0, y: 0, height: 0 }
  const crouch = new Spring(260, 20), lean = new Spring(120, 15), coatL = new Spring(150, 13), coatR = new Spring(150, 13), flare = new Spring(70, 9)

  const shaking = (now: number) => mood === 'error' && now - moodAt < SHAKE_SECONDS * 1000

  function desiredPose(now: number): Pose {
    const pose = rest()
    const speed = Math.abs(body.vx) / MAX_SPEED
    if (!body.grounded) {
      const lift = THREE.MathUtils.clamp(-body.vy / 6, -0.6, 1)
      const spreadArms = body.gliding ? 0.6 : 0.5 + lift * 0.5
      pose.armL = [0.25, 0, spreadArms]; pose.armR = [0.25, 0, -spreadArms]
      pose.forearmL = [-0.5, 0, 0]; pose.forearmR = [-0.4, 0, 0]
      // Legs tuck on the way up, trail under the boots, and reach for the ground on the way down.
      const [front, back, bend] = body.gliding ? [0.12, 0.3, 0.25] : body.vy > 0 ? [-0.4, 0.2, 0.75] : [-0.22, 0.1, 0.3]
      pose.legL = [front, 0, 0]; pose.legR = [back, 0, 0]
      pose.shinL = [bend, 0, 0]; pose.shinR = [bend * 0.8, 0, 0]
      return pose
    }
    if (speed > 0.04) {
      const reach = STRIDE * Math.min(1, 0.35 + speed * 0.65)
      const swing = Math.sin(gait), lift = Math.cos(gait)
      pose.legL = [reach * swing, 0, 0]; pose.legR = [-reach * swing, 0, 0]
      pose.shinL = [KNEE * speed * Math.max(0, -lift) + 0.06, 0, 0]; pose.shinR = [KNEE * speed * Math.max(0, lift) + 0.06, 0, 0]
      pose.armL = [-0.6 * speed * swing, 0, 0.1]; pose.armR = [0.6 * speed * swing, 0, -0.1]
      pose.forearmL = [-0.35 - 0.35 * speed, 0, 0]; pose.forearmR = [-0.35 - 0.35 * speed, 0, 0]
      return pose
    }
    if (shaking(now) && !reducedMotion.matches) {
      pose.head = [0, Math.sin((now - moodAt) / 1000 / SHAKE_SECONDS * Math.PI * 5) * 0.45, 0]
      return pose
    }
    if (mood === 'success') {
      pose.head = [-0.15, 0, 0.12]
      pose.armL = [-2.6, 0, 0]; pose.armR = [-2.6, 0, 0]
      pose.forearmL = [-0.4, 0, 0]; pose.forearmR = [-0.4, 0, 0]
      return pose
    }
    if (covering) {
      pose.armL = [-1.72, -0.2, -0.74]; pose.armR = [-1.72, 0.2, 0.74]
      pose.forearmL = [-1.62, 0, 0]; pose.forearmR = [-1.62, 0, 0]
      return pose
    }
    if (target) {
      joints.head.getWorldPosition(headWorld).project(camera)
      const box = host.getBoundingClientRect()
      const head = { x: box.left + (headWorld.x + 1) / 2 * box.width, y: box.top + (1 - headWorld.y) / 2 * box.height }
      const { yaw, pitch } = headAngles(head, target, Math.max(320, window.innerWidth * 0.3))
      pose.head = [pitch, yaw, 0]
    }
    return pose
  }

  const nearFace = (now: number) => !expanded && body.grounded && !direction && (close || (mood === 'error' && now - moodAt < ERROR_CLOSE_SECONDS * 1000))

  function frameCamera(now: number, delta: number, snap: boolean) {
    if (direction || !body.grounded) playedAt = now
    const face = nearFace(now)
    const playing = expanded || now - playedAt < PLAY_SECONDS * 1000
    // Narrow screens pull back until there is room to see where he is going.
    const height = face ? covering ? Math.max(0.62, 0.62 / camera.aspect) : Math.max(0.5, 0.5 / camera.aspect) : playing ? Math.max(expanded ? 4.6 : 3.7, 3.3 / camera.aspect) : Math.max(2.5, 1.7 / camera.aspect)
    const reach = Math.max(0, WORLD.right + 1 - height * camera.aspect / 2)
    const wanted = {
      x: playing && !face ? THREE.MathUtils.clamp(body.x + body.vx * 0.25, -reach, reach) : body.x,
      y: face ? FACE_HEIGHT + body.y : height * 0.34 + body.y * (playing ? 0.8 : 1),
      height,
    }
    for (const axis of ['x', 'y', 'height'] as const) view[axis] = snap ? wanted[axis] : THREE.MathUtils.damp(view[axis], wanted[axis], axis === 'height' ? 3.6 : 4.5, delta)
    const distance = view.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    // Looks slightly down on the desk, and straight at him up close.
    const down = 0.13 * THREE.MathUtils.smoothstep(view.height, 0.8, 2.4) + 0.02
    camera.position.set(view.x, view.y + distance * down, distance)
    camera.lookAt(view.x, view.y, 0)
  }

  function animate(now: number, delta: number, calm: boolean) {
    const ease = (from: number, to: number, speed: number) => calm ? to : THREE.MathUtils.damp(from, to, speed, delta)
    if (direction) { facing = direction; stoppedAt = now }
    else if (body.grounded && now - stoppedAt > 350) facing = 0

    const pose = desiredPose(now)
    const moving = Math.abs(body.vx) > 0.1
    const dip = calm ? 0 : THREE.MathUtils.clamp(crouch.value, 0, 0.62)
    for (const leg of ['legL', 'legR'] as const) pose[leg][0] -= dip
    for (const shin of ['shinL', 'shinR'] as const) pose[shin][0] += dip * 2
    for (const joint of Object.keys(JOINTS) as Joint[]) {
      const isLeg = joint.startsWith('leg') || joint.startsWith('shin')
      const speed = isLeg ? (body.grounded ? 30 : 12) : shaking(now) ? 22 : moving ? 11 : 8
      for (const axis of [0, 1, 2]) current[joint][axis] = ease(current[joint][axis], pose[joint][axis], speed)
      const [x, y, z] = current[joint]
      joints[joint].rotation.set(x, y, z, joints[joint].rotation.order)
    }

    // Cloth: each half follows its leg a little late, trails a run and lifts in a fall.
    const forward = Math.abs(body.vx) / MAX_SPEED
    const drag = forward * 0.16 + (body.gliding ? 0.12 : 0)
    const lift = body.grounded ? forward * 0.03 : THREE.MathUtils.clamp(-body.vy * 0.045, -0.04, 0.3)
    for (const [side, bone, spring] of [[1, coat.left, coatL], [-1, coat.right, coatR]] as const) {
      const leg = current[side > 0 ? 'legL' : 'legR'][0]
      const swing = calm ? leg : spring.value
      bone.rotation.set(swing, 0, side * (calm ? 0 : flare.value))
      if (!calm) for (let t = 0; t < delta; t += STEP) spring.to(leg * 0.9 + drag, STEP)
    }
    if (!calm) for (let t = 0; t < delta; t += STEP) flare.to(lift, STEP)

    // His eyes show around the hands, so he also shuts them.
    const eyesShut = covering && body.grounded && !moving && mood === 'idle'
    for (const lens of lenses) lens.emissiveIntensity = ease(lens.emissiveIntensity, eyesShut ? 0 : 0.35, 9)
    // The eyes lead and the head follows.
    const [headPitch, headYaw] = pose.head
    eyes.update(now, delta, THREE.MathUtils.clamp((headYaw - current.head[1]) * 0.8 + headYaw * 0.2, -0.45, 0.45), THREE.MathUtils.clamp(headPitch * 0.8, -0.22, 0.25), eyesShut, calm)

    // Rest the lower boot on the ground; the body rises and dips with the step by itself.
    const sole = Math.min(soleHeight(current.legL[0], current.shinL[0]), soleHeight(current.legR[0], current.shinR[0]))
    model.position.set(body.x, body.y + (body.grounded ? -0.8 - sole : 0), 0)
    model.rotation.y = ease(model.rotation.y, facing * 1.25, 12)
    model.rotation.x = calm ? 0 : lean.value
    model.rotation.z = calm || moving || !body.grounded ? 0 : Math.sin(now / 1700) * 0.006
  }

  function simulate(delta: number) {
    // The scene can only advance in whole steps; the rest waits for the next frame.
    spare += delta
    for (; spare >= STEP; spare -= STEP) {
      const before = body
      body = step(body, direction, STEP)
      const landing = body.grounded && !before.grounded ? -before.vy : 0
      if (landing) crouch.velocity += Math.min(landing, 9) * 1.15
      crouch.to(0, STEP)
      const push = body.grounded ? (body.vx - before.vx) / STEP * 0.008 : 0
      const heading = Math.sign(facing || 1)
      lean.to(heading * (body.vx / MAX_SPEED * (body.gliding ? 0.3 : 0.07) + push), STEP)
      if (body.grounded) gait += Math.abs(body.x - before.x) / CYCLE * Math.PI * 2
      world.step(body, landing)
    }
  }

  function draw() {
    const blur = 1 - THREE.MathUtils.smoothstep(view.height, 0.95, 2)
    if (blur <= 0.01) {
      camera.layers.enableAll()
      renderer.clear()
      renderer.render(scene, camera)
      return
    }
    soft.set(blur * 0.05, camera.aspect)
    camera.layers.set(0)
    renderer.setRenderTarget(soft.target)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(soft.scene, camera)
    camera.layers.set(FOCUS_LAYER)
    renderer.render(scene, camera)
  }

  function tick(now: number) {
    // The first frame can carry a timestamp from before the scene existed.
    const delta = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05)
    last = now
    const calm = reducedMotion.matches
    simulate(delta)
    animate(now, delta, calm)
    model.updateMatrixWorld()
    world.sync()
    boots.update(body.thrust * Math.min(1, 0.35 + body.fuel), delta, renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), body.vx)
    // Shadows only need to cover what is around him.
    sun.target.position.set(view.x, floorBelow(body.x, body.y), 0)
    sun.position.copy(sun.target.position).addScaledVector(SUN, 12)
    frameCamera(now, delta, calm || view.height === 0)
    camera.updateMatrixWorld()
    draw()
    frame = requestAnimationFrame(tick)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height)
    soft.target.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  const contextLost = () => { cancelAnimationFrame(frame); onLost() }
  renderer.domElement.addEventListener('webglcontextlost', contextLost)
  // Drawing costs battery, so it stops while he is scrolled out of view. This also starts the first frame.
  const watcher = new IntersectionObserver(entries => {
    cancelAnimationFrame(frame)
    if (!entries[entries.length - 1].isIntersecting) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  })
  watcher.observe(host)

  return {
    lookAt(point: { x: number; y: number } | null) { target = point },
    /** `field` is the form field in use: any of them brings the face close, and he covers his eyes for the password. */
    attend(field: 'text' | 'password' | null) { close = field !== null; covering = field === 'password' },
    setMood(next: GizmoMood) { mood = next; moodAt = performance.now() },
    walk(next: number) { direction = next },
    jump() { body = press(body) },
    letGoJump() { body = release(body) },
    setExpanded(value: boolean) { expanded = value },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect(); watcher.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
      boots.dispose(); coat.dispose(); eyes.dispose(); soft.dispose(); world.dispose()
      sun.shadow.dispose()
      model.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.geometry.dispose()
        for (const material of [node.material].flat()) material.dispose()
      })
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove()
    },
  }
}
