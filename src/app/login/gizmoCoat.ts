import * as THREE from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'

const HIP_HEIGHT = 0.8
const WAIST = 0.86
const HEM = 0.36

/**
 * The model's coat is one rigid shell, which would pin the legs. This hangs each half from its own hip bone,
 * so the cloth can follow the legs, trail behind a run and flare in a fall.
 */
export function hangCoat(model: THREE.Object3D) {
  const shell = model.getObjectByName('mesh_skirt')
  if (!(shell instanceof THREE.Mesh) || !shell.parent) throw new Error('Gizmo model has no "mesh_skirt" mesh')
  // The export has long triangles from waist to hem; bending needs points in between.
  const geometry = new TessellateModifier(0.07, 5).modify(shell.geometry)
  shell.geometry.dispose()

  const position = geometry.getAttribute('position')
  const indices = new Uint16Array(position.count * 4), weights = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const drop = THREE.MathUtils.smoothstep(WAIST - position.getY(i), 0, WAIST - HEM)
    const left = THREE.MathUtils.smoothstep(position.getX(i), -0.09, 0.09)
    indices.set([0, 1, 2, 0], i * 4)
    weights.set([1 - drop, drop * left, drop * (1 - left), 0], i * 4)
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))

  const waist = new THREE.Bone(), left = new THREE.Bone(), right = new THREE.Bone()
  left.position.set(0.07, HIP_HEIGHT, 0); right.position.set(-0.07, HIP_HEIGHT, 0)
  waist.add(left, right)
  const coat = new THREE.SkinnedMesh(geometry, shell.material)
  coat.name = shell.name
  coat.frustumCulled = false
  coat.add(waist)
  shell.parent.add(coat)
  shell.removeFromParent()
  coat.updateMatrixWorld(true)
  coat.bind(new THREE.Skeleton([waist, left, right]))
  return { left, right, dispose() { coat.skeleton.dispose() } }
}
