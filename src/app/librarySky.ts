import { surface } from './libraryLayers'

// Main coastlines traced on a 682 × 653 reference of public/world-map.jpg.
// Tiny islands and cartographic ornaments are deliberately omitted.
const coasts = [
  [
    167, 181, 186, 197, 209, 183, 230, 207, 272, 224, 247, 236, 278, 246, 312, 242, 318, 271, 293, 307, 295, 345, 275,
    334, 269, 346, 295, 354, 286, 392, 263, 399, 262, 448, 238, 468, 262, 500, 246, 529, 254, 542, 224, 560, 190, 538,
    185, 522, 126, 500, 109, 430, 98, 396, 104, 380, 85, 356, 98, 318, 145, 341, 137, 297, 116, 309, 115, 268, 135,
    244, 145, 200,
  ],
  [
    393, 362, 384, 315, 416, 319, 441, 278, 455, 291, 487, 267, 499, 280, 474, 295, 498, 309, 513, 267, 547, 308, 516,
    322, 529, 346, 540, 331, 546, 355, 512, 378, 533, 401, 565, 414, 575, 453, 554, 480, 574, 505, 536, 520, 531, 508,
    507, 530, 486, 520, 462, 538, 423, 524, 384, 541, 328, 517, 331, 492, 372, 485, 364, 459, 329, 469, 325, 438, 360,
    428, 352, 410, 387, 394, 379, 372,
  ],
  [
    281, 154, 304, 133, 336, 146, 367, 126, 396, 151, 414, 134, 448, 160, 431, 185, 440, 210, 392, 216, 374, 197, 339,
    211, 295, 193,
  ],
  [202, 121, 219, 111, 238, 114, 259, 100, 264, 130, 245, 135, 255, 150, 230, 160, 226, 134],
  [354, 264, 374, 248, 402, 273, 388, 296, 378, 280],
  [393, 581, 413, 564, 470, 594, 508, 596, 532, 574, 504, 608, 469, 620, 441, 589, 420, 580],
  [534, 579, 564, 567, 562, 601, 543, 596],
]

// Noan, Solária, Akos, Pedraluna, Khal’Guldur, Sverdflis, Falandir and Kandar.
// Pixel positions in mapLocations.ts, projected into the same space as the coasts.
const beacons = [
  [2375, 3975],
  [2423, 4848],
  [2807, 4631],
  [2465, 3382],
  [3915, 1344],
  [3686, 1548],
  [1724, 5003],
  [6302, 5104],
]

export function ramp(start: number, end: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return x * x * (3 - 2 * x)
}

function randomSequence() {
  let state = 421
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function skyPoints() {
  const random = randomSequence()
  const stars = Array.from({ length: 390 }, () => ({
    x: random() * 1713,
    y: random() * 969,
    phase: random() * 6.28,
    z: random(),
    speed: 0.32 + random() * 0.92,
  }))
  const outline = coasts.flatMap((path) => {
    const points = []
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i],
        y = path[i + 1]
      const dx = path[(i + 2) % path.length] - x,
        dy = path[(i + 3) % path.length] - y
      const count = Math.ceil(Math.hypot(dx, dy) / 4.8)
      for (let j = 0; j < count; j++) {
        points.push({
          x: x + (dx * j) / count - 330 + random() * 3 - 1.5,
          y: y + (dy * j) / count - 360 + random() * 3 - 1.5,
          phase: random() * 6.28,
          depth: random(),
          bright: j === 0,
        })
      }
    }
    return points
  })
  return { stars, outline }
}

function glow(color: string) {
  const c = surface(48, 48)
  const gradient = c.createRadialGradient(24, 24, 0, 24, 24, 24)
  gradient.addColorStop(0, '#fffdeb')
  gradient.addColorStop(0.12, color)
  gradient.addColorStop(0.32, color + '4d')
  gradient.addColorStop(1, color + '00')
  c.fillStyle = gradient
  c.fillRect(0, 0, 48, 48)
  return c.canvas
}

export function makeSky(art: HTMLImageElement) {
  const sky = surface(1713, 969)
  const base = sky.createLinearGradient(0, 0, 0, 969)
  base.addColorStop(0, '#062233')
  base.addColorStop(0.65, '#0c344b')
  base.addColorStop(1, '#35617b')
  sky.fillStyle = base
  sky.fillRect(0, 0, 1713, 969)
  const clouds = surface(720, 705)
  clouds.drawImage(art, 497, 7, 720, 705, 0, 0, 720, 705)
  clouds.globalCompositeOperation = 'destination-in'
  const edge = clouds.createLinearGradient(0, 0, 720, 0)
  edge.addColorStop(0, 'transparent')
  edge.addColorStop(0.23, 'black')
  edge.addColorStop(0.76, 'black')
  edge.addColorStop(1, 'transparent')
  clouds.fillStyle = edge
  clouds.fillRect(0, 0, 720, 705)
  const bottom = clouds.createLinearGradient(0, 396, 0, 668)
  const top = clouds.createLinearGradient(0, 0, 0, 92)
  top.addColorStop(0, 'transparent')
  top.addColorStop(1, 'black')
  clouds.fillStyle = top
  clouds.fillRect(0, 0, 720, 705)
  bottom.addColorStop(0, 'black')
  bottom.addColorStop(1, 'transparent')
  clouds.fillStyle = bottom
  clouds.fillRect(0, 0, 720, 705)
  clouds.globalCompositeOperation = 'destination-out'
  const fade = clouds.createLinearGradient(0, 340, 0, 428)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(1, 'black')
  clouds.fillStyle = fade
  const cut = surface(720, 705)
  cut.fillStyle = fade
  cut.fillRect(0, 340, 720, 365)
  cut.globalCompositeOperation = 'destination-in'
  const sides = cut.createLinearGradient(0, 0, 720, 0)
  sides.addColorStop(0.19, 'black')
  sides.addColorStop(0.3, 'transparent')
  sides.addColorStop(0.78, 'transparent')
  sides.addColorStop(0.89, 'black')
  cut.fillStyle = sides
  cut.fillRect(0, 0, 720, 705)
  clouds.drawImage(cut.canvas, 0, 0)
  // A diffuse filament uses the same painted nebula. It drifts across the
  // distant cloud bank at a different angle, without stretching the library.
  const veil = surface(400, 320)
  veil.drawImage(art, 651, 53, 400, 320, 0, 0, 400, 320)
  veil.globalCompositeOperation = 'destination-in'
  const halo = veil.createRadialGradient(200, 160, 12, 200, 160, 160)
  halo.addColorStop(0, 'black')
  halo.addColorStop(1, 'transparent')
  veil.fillStyle = halo
  veil.fillRect(0, 0, 400, 320)
  return {
    ...skyPoints(),
    veil: veil.canvas,
    sky: sky.canvas,
    clouds: clouds.canvas,
    cool: glow('#9ce6ff'),
    warm: glow('#ffdb91'),
  }
}

type Sky = ReturnType<typeof makeSky>
type Context = CanvasRenderingContext2D

export function firmament(ctx: Context, sky: Sky, t: number, p: number, mx: number, my: number) {
  ctx.drawImage(sky.sky, 0, 0)
  ctx.save()
  ctx.translate(857 + 16 * Math.sin(t * 0.31) + mx * 3, 289 + 13 * Math.sin(t * 0.29) + my * 3 + 155 * p)
  ctx.rotate(0.071 * Math.sin(t * 0.22) + p * 0.16)
  ctx.scale(1.13 + p * 2.25, 1.28 + p * 1.58)
  ctx.drawImage(sky.clouds, -360, -340)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = 0.33
  ctx.rotate(0.38 * Math.sin(0.3 * t) + 0.3 * p)
  ctx.scale(0.82 + 0.07 * Math.sin(t * 0.37), 0.91)
  ctx.drawImage(sky.clouds, -360 + 48 * Math.cos(0.32 * t), -350 + 34 * Math.sin(t * 0.37))
  ctx.restore()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.2 + 0.065 * Math.sin(t * 0.54)
  ctx.translate(845 + 78 * Math.sin(t * 0.37) + 12 * mx, 172 + 64 * Math.cos(t * 0.32) + p * 250)
  ctx.rotate(0.7 * Math.sin(t * 0.36) + p)
  ctx.scale(1.22 + p * 1.5, 0.7 + p)
  ctx.drawImage(sky.veil, -200, -160)
  ctx.restore()
  ctx.save()
  ctx.fillStyle = '#06172c'
  ctx.globalAlpha = 0.63 * ramp(0.21, 0.71, p)
  ctx.fillRect(0, 0, 1713, 969)
  ctx.globalCompositeOperation = 'lighter'
  for (const star of sky.stars) {
    const { phase, z, speed } = star
    const k = 1 / (1 - p * (0.12 + 0.77 * z))
    const orbit = phase + t * (0.07 + z * 0.12)
    const x = 857 + (star.x - 857 + mx * 8 * z + Math.cos(orbit) * 16) * k
    const y = 338 + (star.y - 338 + my * 8 * z + Math.sin(orbit) * 10) * k + 100 * p
    if (x < 0 || x > 1713 || y < 0 || y > 969) continue
    const blink = (0.5 + 0.5 * Math.sin(t * speed + phase)) ** 3
    const radius = (1.5 + z * z * 4 + blink * 2) * Math.min(k, 1.9)
    ctx.globalAlpha = (0.21 + 0.68 * blink) * (0.42 + 0.58 * z)
    ctx.drawImage(phase > 4.9 ? sky.warm : sky.cool, x - radius, y - radius, radius * 2, radius * 2)
  }
  ctx.restore()
}

export function constellation(ctx: Context, sky: Sky, t: number, p: number, width: number, height: number) {
  if (p <= 0.34) return
  ctx.save()
  ctx.translate(856.5, 484.5 + height * (0.12 + 0.065 * ramp(0.6, 1, p)))
  const scale = Math.min(width * 0.00154, height * 0.00096) * (0.86 + 0.21 * p)
  ctx.scale(scale, scale)
  ctx.globalCompositeOperation = 'lighter'
  const start = ramp(0.33, 0.76, p)
  const strength = ramp(0.34, 0.6, p)
  for (const { x, y, phase, depth, bright } of sky.outline) {
    const settle = ramp(depth * 0.38, 0.62 + depth * 0.38, start)
    const spread = (1 - settle) * 150
    const u = x + spread * Math.cos(phase),
      v = y + spread * Math.sin(phase)
    const r = (bright ? 10 : 5.1) + Math.sin(t * 0.9 + phase) * 1.2
    ctx.globalAlpha = strength * (0.11 + 0.82 * settle) * (0.78 + 0.21 * Math.sin(phase + t))
    ctx.drawImage(bright ? sky.warm : sky.cool, u - r, v - r, 2 * r, 2 * r)
    if (settle > 0.8) {
      ctx.fillStyle = bright ? '#ffde9b' : '#9cdffb'
      ctx.globalAlpha *= ramp(0.8, 1, settle)
      ctx.fillRect(u - 1, v - 1, 2, 2)
    }
  }
  beacons.forEach(([x, y], i) => {
    const r = 18 + Math.sin(i * 2 + t * 1.7) * 3
    ctx.globalAlpha = ramp(0.64, 0.91, p)
    ctx.drawImage(sky.warm, (x * 682) / 8192 - 330 - r, (y * 653) / 7842 - 360 - r, 2 * r, 2 * r)
  })
  ctx.restore()
}
