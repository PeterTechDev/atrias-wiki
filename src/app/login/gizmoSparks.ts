import * as THREE from 'three'

const COUNT = 150
const LIFE = 0.42

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  glow.addColorStop(0, '#ffffffff'); glow.addColorStop(0.35, '#ffffff99'); glow.addColorStop(1, '#ffffff00')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

/** Rocket boots: a hot core at each sole and a stream of sparks that spreads out below it. */
export function createBoots(scene: THREE.Scene, shins: THREE.Object3D[]) {
  const map = glowTexture()
  const nozzles = shins.map((shin, i) => {
    const nozzle = new THREE.Object3D()
    nozzle.position.set(i ? -0.02 : 0.02, -0.415, 0.03)
    shin.add(nozzle)
    return nozzle
  })
  const position = new Float32Array(COUNT * 3), age = new Float32Array(COUNT).fill(1)
  const velocity = Array.from({ length: COUNT }, () => new THREE.Vector3())
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('age', new THREE.BufferAttribute(age, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, scale: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute float age; uniform float scale; varying float vAge;
      void main() {
        vAge = age;
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = age >= 1.0 ? 0.0 : scale * mix(0.17, 0.05, age) / -eye.z;
      }`,
    // Premultiplied so the same sparks read against both the bright window and the dark books.
    fragmentShader: `
      uniform sampler2D map; varying float vAge;
      void main() {
        float glow = texture2D(map, gl_PointCoord).a * (1.0 - vAge) ;
        vec3 color = mix(vec3(0.92, 1.0, 0.97), vec3(0.05, 0.78, 0.68), smoothstep(0.0, 0.4, vAge));
        gl_FragColor = vec4(color * glow, glow * 0.75);
      }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  const sparks = new THREE.Points(geometry, material)
  sparks.frustumCulled = false
  const light = new THREE.PointLight(0x4fe8d0, 0, 4)
  scene.add(sparks, light)
  const at = new THREE.Vector3()
  let next = 0, owed = 0
  return {
    /** `power` runs from 0 (off) to 1; `pixels` is how tall one unit is on screen at a distance of one. */
    update(power: number, seconds: number, pixels: number, drift: number) {
      material.uniforms.scale.value = pixels
      owed = power > 0 ? owed + seconds * 260 * power : 0
      for (; owed >= 1; owed--) {
        nozzles[next % 2].getWorldPosition(at)
        at.toArray(position, next * 3)
        velocity[next].set(drift * 0.35 + (Math.random() - 0.5) * 0.7, -2.6 - Math.random() * 1.4, (Math.random() - 0.5) * 0.7)
        age[next] = 0
        next = (next + 1) % COUNT
      }
      for (let i = 0; i < COUNT; i++) {
        if (age[i] >= 1) continue
        age[i] = Math.min(1, age[i] + seconds / LIFE)
        position[i * 3] += velocity[i].x * seconds; position[i * 3 + 1] += velocity[i].y * seconds; position[i * 3 + 2] += velocity[i].z * seconds
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.age.needsUpdate = true
      nozzles[0].getWorldPosition(light.position)
      light.position.y -= 0.25; light.position.z += 0.35
      light.intensity = power * 3.2
    },
    dispose() { sparks.removeFromParent(); light.removeFromParent(); geometry.dispose(); material.dispose(); map.dispose() },
  }
}
