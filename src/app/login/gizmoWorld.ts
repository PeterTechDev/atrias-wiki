import * as THREE from 'three'
import { PLATFORMS, WORLD } from '@/lib/gizmoGame'

const STONE = 0x465070
const ROCK = 0x2c3454
const GOLD = 0xc6a862
const TEAL = 0x1fae9d

// Repeatable scatter, so the ruins look the same on every visit.
const scatter = (seed: number) => { const n = Math.sin(seed * 127.1) * 43758.5453; return n - Math.floor(n) }

function skyTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 4; canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  const sky = ctx.createLinearGradient(0, 0, 0, 256)
  sky.addColorStop(0, '#0a1628'); sky.addColorStop(0.55, '#1f2850'); sky.addColorStop(0.85, '#4a4672'); sky.addColorStop(1, '#8a6a72')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 4, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Floating ruins at night: the walkable surfaces come from PLATFORMS, everything else is scenery behind them. */
export function createGizmoWorld(scene: THREE.Scene) {
  const world = new THREE.Group()
  const sky = skyTexture()
  scene.background = sky
  scene.fog = new THREE.Fog(0x2b3158, 14, 46)
  scene.add(world)

  const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, envMapIntensity: 0.5 })
  const glow = (color: number, strength: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength, roughness: 0.4, flatShading: true })
  const materials = { stone: matte(STONE), pale: matte(0x747c9a), rock: matte(ROCK), moss: matte(0x365a4e), pine: matte(0x1b3f44), trunk: matte(0x4a3428), gold: matte(GOLD), lamp: glow(0xff9d3a, 0.9), crystal: glow(TEAL, 0.6) }
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = world) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  // An island is a mossy slab over a rough, tapering underside.
  function island(left: number, right: number, top: number, depth: number, drop: number, z = 0) {
    const width = right - left, x = (left + right) / 2
    add(new THREE.BoxGeometry(width, 0.12, depth), materials.moss, x, top - 0.06, z)
    add(new THREE.BoxGeometry(width - 0.08, 0.26, depth - 0.08), materials.stone, x, top - 0.25, z)
    const under = add(new THREE.ConeGeometry(0.72, 1, 7, 2), materials.rock, x, top - 0.38 - drop / 2, z)
    under.rotation.x = Math.PI
    under.scale.set(width * 0.68, drop, depth * 0.68)
  }
  function column(x: number, z: number, base: number, height: number, broken: boolean) {
    add(new THREE.BoxGeometry(0.72, 0.18, 0.72), materials.pale, x, base + 0.09, z)
    add(new THREE.CylinderGeometry(0.23, 0.27, height, 10), materials.pale, x, base + 0.18 + height / 2, z)
    if (broken) add(new THREE.CylinderGeometry(0.05, 0.23, 0.25, 6), materials.pale, x, base + 0.3 + height, z).rotation.z = 0.35
    else add(new THREE.BoxGeometry(0.7, 0.2, 0.7), materials.pale, x, base + 0.28 + height, z)
  }
  function lantern(x: number, z: number) {
    add(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 6), materials.gold, x, 0.85, z)
    add(new THREE.OctahedronGeometry(0.15), materials.lamp, x, 1.85, z)
    add(new THREE.ConeGeometry(0.19, 0.16, 6), materials.gold, x, 2.05, z)
    const light = new THREE.PointLight(0xffb45c, 5, 5)
    light.position.set(x, 1.8, z + 0.5)
    world.add(light)
  }
  function crystals(x: number, y: number, z: number, size: number) {
    for (const [dx, tilt, scale] of [[0, 0, 1], [-0.22, 0.4, 0.6], [0.24, -0.35, 0.7]]) {
      const shard = add(new THREE.OctahedronGeometry(0.2), materials.crystal, x + dx * size, y + 0.34 * scale * size, z)
      shard.scale.set(0.7 * scale * size, 2 * scale * size, 0.7 * scale * size)
      shard.rotation.z = tilt
    }
  }
  function pine(x: number, z: number, size: number) {
    add(new THREE.CylinderGeometry(0.08 * size, 0.11 * size, 0.6 * size, 5), materials.trunk, x, 0.3 * size, z)
    for (const tier of [0, 1, 2]) add(new THREE.ConeGeometry((0.75 - tier * 0.18) * size, 0.95 * size, 7), materials.pine, x, (0.95 + tier * 0.52) * size, z)
  }

  island(WORLD.left - 1, WORLD.right + 1, 0, 5, 5, -1.1)
  for (let x = WORLD.left - 0.5, i = 0; x < WORLD.right + 0.8; x += 0.95, i++) {
    add(new THREE.BoxGeometry(0.86, 0.05, 1.1 + scatter(i) * 0.3), i % 3 ? materials.stone : materials.pale, x, 0.001, 0.05 + scatter(i + 40) * 0.12).rotation.y = (scatter(i + 80) - 0.5) * 0.08
  }
  for (const { left, right, top } of PLATFORMS) island(left, right, top, 1.7, Math.min(0.7 + (right - left) * 0.28, top - 0.6))

  for (const [x, height, broken] of [[-1.9, 2.5, 0], [1.9, 2.5, 0], [-11.4, 1.5, 1], [-6, 1.1, 1], [8.2, 2.1, 1], [12.2, 2.6, 0]]) column(x, -2.2, 0, height, !!broken)
  add(new THREE.BoxGeometry(4.6, 0.3, 0.8), materials.pale, 0, 3.02, -2.2)
  add(new THREE.OctahedronGeometry(0.24), materials.crystal, 0, 3.5, -2.2)
  for (const x of [-2.75, 5.1, -8.4]) lantern(x, -1.5)
  for (const [x, z, size] of [[-4.4, -2.7, 1.5], [-9.6, -2.8, 1.9], [3.6, -2.9, 1.7], [6.7, -2.6, 1.3], [10.3, -2.8, 1.8]]) pine(x, z, size)
  crystals(10.4, 3.6, -0.55, 1.1)
  crystals(-8.6, 2.7, -0.55, 1.1)
  crystals(12.9, 0, -1.3, 0.8)
  crystals(-12.8, 0, -1.2, 0.8)

  // Far scenery. Real depth gives the parallax as the camera follows him.
  const ridge = (z: number, base: number, height: number, color: number, seed: number) => {
    const shape = new THREE.Shape()
    shape.moveTo(-60, -30)
    for (let x = -60, i = 0; x <= 60; x += 3, i++) shape.lineTo(x, base + height * (0.35 + 0.65 * scatter(i + seed)) * (i % 2 ? 1 : 0.55))
    shape.lineTo(60, -30)
    add(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false }), 0, 0, z)
  }
  ridge(-34, -2.5, 9, 0x39406a, 1)
  ridge(-24, -4, 6.5, 0x28305a, 50)
  ridge(-16, -4.5, 4.4, 0x1b2446, 90)
  add(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ color: 0xf6e7c4, fog: false }), 4, 11, -40)
  add(new THREE.CircleGeometry(4.2, 48), new THREE.MeshBasicMaterial({ color: 0xf6e7c4, fog: false, transparent: true, opacity: 0.1 }), 4, 11, -39.9)
  const stars = new Float32Array(420 * 3)
  for (let i = 0; i < 420; i++) stars.set([(scatter(i) - 0.5) * 100, 1 + scatter(i + 500) * 26, -42], i * 3)
  const starField = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3))
  world.add(new THREE.Points(starField, new THREE.PointsMaterial({ color: 0xfff4d6, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.75 })))

  return () => {
    world.traverse(node => {
      if (!(node instanceof THREE.Mesh || node instanceof THREE.Points)) return
      node.geometry.dispose()
      for (const material of [node.material].flat()) material.dispose()
    })
    sky.dispose()
  }
}
