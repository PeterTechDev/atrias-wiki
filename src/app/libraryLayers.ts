// All paths refer to the 1713 × 969 painting. Separate the original ink once,
// then project each sheet as a gently curved strip of paper.
type Context = CanvasRenderingContext2D
export function surface(width: number, height: number) {
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  return layer.getContext('2d')!
}

const outlines: [number, number, number, number, number, string][] = [
  [404, 223, 94, 77, 0.45, 'M406 226 Q448 255 466 261 Q480 285 495 296 L455 285 L440 294 Q412 252 406 226Z'],
  [
    1197,
    166,
    122,
    61,
    0.64,
    'M1200 223 Q1198 210 1210 211 Q1224 211 1251 182 Q1290 179 1316 169 L1290 221 L1255 207 L1237 217 Q1209 214 1200 223Z',
  ],
  [486, 637, 85, 56, 0.73, 'M488 657 L535 640 L568 653 L526 690 Q504 686 488 657Z'],
  [
    1141,
    417,
    109,
    96,
    0.86,
    'M1144 435 L1207 420 Q1210 421 1214 448 L1230 481 L1244 477 L1248 490 L1183 510 Q1157 494 1144 435Z',
  ],
  [
    1259,
    541,
    124,
    77,
    1.14,
    'M1262 609 Q1262 601 1276 601 Q1305 587 1319 548 Q1342 553 1379 544 Q1376 574 1321 615Z',
  ],
  [
    1381,
    239,
    120,
    142,
    1.27,
    'M1426 262 Q1422 243 1433 244 L1495 242 C1497 269 1510 311 1468 368 Q1462 378 1454 377 L1389 370 C1379 364 1385 344 1398 348 C1424 351 1442 286 1426 262Z',
  ],
  [
    1139,
    629,
    99,
    95,
    1.48,
    'M1142 716 Q1141 705 1149 706 L1161 706 C1185 687 1168 654 1180 652 L1232 632 C1237 674 1227 706 1204 720 L1145 719Z',
  ],
  [
    424,
    440,
    208,
    131,
    1.68,
    'M427 453 Q426 439 438 446 Q463 460 521 460 C534 460 539 520 594 543 L619 542 C631 542 632 560 622 562 L558 567 Q519 555 493 530 Q449 508 427 453Z',
  ],
]

export function separate(art: HTMLImageElement) {
  const room = surface(1713, 969)
  room.drawImage(art, 0, 0)
  const sheets = outlines.map(([x, y, w, h, depth, d]) => {
    const ctx = surface(w, h)
    const edge = new Path2D(d)
    ctx.translate(-x, -y)
    ctx.clip(edge)
    ctx.drawImage(art, 0, 0)
    // Fill only the occluded region from the surrounding dark wall. Interpolate
    // along the grain (vertical columns) so no duplicate remains at rest.
    const pixels = room.getImageData(x, y, w, h)
    const blend = surface(w, h)
    const data = pixels.data
    for (let i = 0; i < w; i++) {
      for (let j = 1; j < h - 1; j++) {
        for (let k = 0; k < 3; k++) {
          const start = i * 4 + k
          data[start + j * w * 4] = data[start] * (1 - j / h) + (data[start + (h - 1) * w * 4] * j) / h
        }
      }
    }
    blend.putImageData(pixels, 0, 0)
    room.save()
    room.lineWidth = 5
    room.strokeStyle = room.createPattern(blend.canvas, 'repeat')!
    room.translate(x, y)
    const local = new Path2D()
    local.addPath(edge, new DOMMatrix().translate(-x, -y))
    room.stroke(local)
    room.clip(local)
    room.drawImage(blend.canvas, 0, 0)
    room.restore()
    return { image: ctx.canvas, x: x + w / 2, y: y + h / 2, w, h, depth }
  })

  const desk = surface(1713, 969)
  // Retain the original falloff around each wick, including the reflected glow.
  const halo = surface(1713, 969)
  for (const [x, y] of [
    [233, 679],
    [356, 605],
    [1297, 710],
    [1466, 580],
  ]) {
    const light = halo.createRadialGradient(x, y, 60, x, y, 163)
    light.addColorStop(0, 'black')
    light.addColorStop(1, 'transparent')
    halo.fillStyle = light
    halo.fillRect(x - 163, y - 163, 326, 326)
  }
  halo.globalCompositeOperation = 'source-in'
  halo.drawImage(room.canvas, 0, 0)
  desk.drawImage(halo.canvas, 0, 0)
  desk.clip(
    new Path2D(
      'M0 969 V925 L169 832 L165 706 L182 717 L216 705 L212 644 L250 644 L254 708 L285 716 L289 662 L276 695 L270 682 L285 614 L322 622 L308 655 L335 646 L335 548 L383 548 L381 647 Q422 649 417 680 L416 800 L510 800 L527 785 L559 726 Q629 763 704 731 Q807 701 849 764 Q854 734 872 767 Q927 710 1052 743 Q1090 760 1144 752 L1189 770 L1217 800 L1248 800 L1247 749 Q1247 729 1280 729 L1280 669 L1311 669 L1314 728 L1327 730 L1313 707 L1339 697 L1363 737 L1348 755 L1347 800 L1400 800 L1399 649 Q1404 626 1444 619 L1444 529 L1490 529 L1489 618 L1539 644 L1539 820 L1713 920 V969Z',
    ),
  )
  desk.drawImage(art, 0, 0)

  // A soft occlusion boundary keeps the warm candle spill separate from the shelves.
  const mask = surface(1713, 969)
  mask.filter = 'blur(36px)'
  mask.fill(
    new Path2D(
      'M-80 895 L132 792 L172 579 L273 571 L329 468 L405 487 L473 740 L548 688 L1180 685 L1228 721 L1272 625 L1367 676 L1420 450 L1516 470 L1605 774 L1790 893 V1080 H-80Z',
    ),
  )
  room.globalCompositeOperation = 'destination-out'
  room.drawImage(halo.canvas, 0, 0)
  room.drawImage(mask.canvas, 0, 0)
  // Feather the inner edges of the two bookcases into the sky.
  const sides = room.createLinearGradient(0, 0, 1713, 0)
  for (const [pos, color] of [
    [0, 'transparent'],
    [0.23, 'transparent'],
    [0.36, 'black'],
    [0.65, 'black'],
    [0.77, 'transparent'],
    [1, 'transparent'],
  ] as const)
    sides.addColorStop(pos, color)
  room.fillStyle = sides
  room.fillRect(0, 0, 1713, 969)
  return { room: room.canvas, desk: desk.canvas, sheets }
}

export function pages(
  ctx: Context,
  sheets: ReturnType<typeof separate>['sheets'],
  time: number,
  travel: number,
  mouseX: number,
  mouseY: number,
  width: number,
) {
  const compact = Math.min(1, width / 1350)
  sheets.forEach(({ image, x, y, w, h, depth }, i) => {
    const phase = time * (0.53 + i * 0.047) + i * 2.36
    const horizontal = (x - 856) * compact
    const portrait = Math.max(0, 1 - width / 900)
    const lift = [-148, -80, 65, 86, 36, -205, 41, 136][i] * portrait
    const scale = 1 / Math.max(0.22, 1 - travel * depth * 0.87)
    const distance = scale * (0.52 + 0.48 * compact)
    const sx = 856 + (horizontal + Math.sin(phase * 0.77) * 9 + mouseX * depth * 6) * scale
    const sy = 386 + (y + lift - 386 + Math.sin(phase) * 13 + Math.sin(phase * 1.62) * 3 + mouseY * depth * 5) * scale
    if (Math.abs(sx - 856) > width / 2 + w * distance || sy < -h * distance || sy > 969 + h * distance) return
    ctx.save()
    ctx.translate(sx, sy)
    ctx.scale(distance, distance)
    ctx.rotate(0.075 * Math.sin(phase * 0.88) + travel * 0.23 * (i % 2 ? 1 : -1))
    ctx.transform(1, 0.035 * Math.cos(phase), 0.06 * Math.sin(phase * 0.67), 1 - 0.035 * Math.cos(phase), 0, 0)
    const bend = (u: number) => Math.sin(phase * 1.15 + u * 3.6) * h * 0.042
    const step = Math.ceil(w / 16)
    for (let j = 0; j < w; j += step) {
      const len = Math.min(w - j, step)
      const dy = bend(j / w)
      ctx.save()
      ctx.translate(j - w / 2, dy - h / 2)
      ctx.transform(1, (bend((j + len) / w) - dy) / len, 0, 1, 0, 0)
      ctx.drawImage(image, j, 0, len, h, 0, 0, len + 0.65, h)
      ctx.restore()
    }
    ctx.restore()
  })
}
