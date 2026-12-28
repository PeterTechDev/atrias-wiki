import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { headAngles } from '@/lib/gizmoGaze'

export type GizmoMood = 'idle' | 'error' | 'success'

const MODEL_URL = '/models/gizmo.glb'
// Joint nodes inside the GLB. Each one has its origin at the joint.
const JOINTS = { head: 'head', armL: 'arm_l', armR: 'arm_r', forearmL: 'forearm_l', forearmR: 'forearm_r' } as const
type Joint = keyof typeof JOINTS
type Pose = Record<Joint, [x: number, y: number, z: number]>

const SHAKE_SECONDS = 0.8
const HEIGHT = 1.6
const rest = (): Pose => ({ head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], forearmL: [0, 0, 0], forearmR: [0, 0, 0] })

export async function createGizmoScene(host: HTMLDivElement, onLost: () => void) {
  const { scene: model } = await new GLTFLoader().loadAsync(MODEL_URL)
  const joints = {} as Record<Joint, THREE.Object3D>
  for (const joint of Object.keys(JOINTS) as Joint[]) {
    const node = model.getObjectByName(JOINTS[joint])
    if (!node) throw new Error(`Gizmo model has no "${JOINTS[joint]}" node`)
    joints[joint] = node
  }
  joints.head.rotation.order = 'YXZ'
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

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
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
  scene.add(key, rim)

  scene.add(model)
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20)

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let target: { x: number; y: number } | null = null
  let covering = false
  let mood: GizmoMood = 'idle'
  let moodAt = 0
  let frame = 0
  let last = performance.now()
  const current = rest()
  const headWorld = new THREE.Vector3()

  function desiredPose(now: number): Pose {
    const pose = rest()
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

  function tick(now: number) {
    const delta = Math.min((now - last) / 1000, 0.05)
    last = now
    const pose = desiredPose(now)
    const speed = mood === 'error' ? 22 : 9
    for (const joint of Object.keys(JOINTS) as Joint[]) {
      for (const axis of [0, 1, 2]) {
        current[joint][axis] = reducedMotion.matches ? pose[joint][axis] : THREE.MathUtils.damp(current[joint][axis], pose[joint][axis], speed, delta)
      }
      const [x, y, z] = current[joint]
      joints[joint].rotation.set(x, y, z, joints[joint].rotation.order)
    }
    // His hands only hide part of each eye, so the lenses go dark while he is not looking.
    const glow = covering ? 0 : 0.5
    for (const eye of eyes) eye.emissiveIntensity = reducedMotion.matches ? glow : THREE.MathUtils.damp(eye.emissiveIntensity, glow, 9, delta)
    model.rotation.z = reducedMotion.matches ? 0 : Math.sin(now / 1700) * 0.008
    renderer.render(scene, camera)
    frame = requestAnimationFrame(tick)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    // Fit the full figure, plus room for raised arms.
    const half = Math.max(HEIGHT * 0.58, 0.62 / camera.aspect)
    camera.position.set(0, HEIGHT * 0.62, half / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.lookAt(0, HEIGHT * 0.54, 0)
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
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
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
