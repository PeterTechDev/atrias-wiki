'use client'

import { useEffect, useRef } from 'react'

// Coordinates in the original painting. CSS crops both layers with center / cover.
const wicks = [[233, 710, 60], [356, 646, 82], [1297, 733, 46], [1466, 618, 76]]
const stars = [[774,53], [995,51], [709,290], [742,221], [868,313], [840,354],
  [750,450], [963,412], [881,249], [822,134], [952,278], [781,237], [904,130]]

function illuminate(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, 'transparent')
  ctx.fillStyle = light
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// Prepare soft edges once, so the painting stays seamless as the light moves.
function fragment(art: HTMLImageElement, x: number, y: number, width: number, height: number, solid: number) {
  const part = document.createElement('canvas')
  part.width = width
  part.height = height
  const ctx = part.getContext('2d')!
  ctx.drawImage(art, -x, -y)
  ctx.scale(width, height)
  const mask = ctx.createRadialGradient(.5, .5, solid, .5, .5, .5)
  mask.addColorStop(0, 'white')
  mask.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 1, 1)
  return part
}

function prepare(art: HTMLImageElement) {
  return {
    cloud: fragment(art, 568, 0, 580, 536, .22),
    flames: wicks.map(([x, y, h]) => fragment(art, x - 30, y - h - 20, 60, h + 36, .36)),
  }
}

function paint(ctx: CanvasRenderingContext2D, art: HTMLImageElement, { cloud, flames }: ReturnType<typeof prepare>, t: number) {
  // Add light against opaque pixels, including across the feathered edges.
  ctx.drawImage(art, 0, 0)
  ctx.save()
  ctx.translate(858 + 5 * Math.sin(.29*t), 268 + 4 * Math.cos(.23*t))
  ctx.rotate(0.026 * Math.sin(t * .19))
  ctx.scale(1 + .013*Math.cos(.31*t), 1 + .018*Math.sin(.26*t))
  ctx.drawImage(cloud, -290, -268)
  ctx.restore()

  ctx.globalCompositeOperation = 'lighter'
  illuminate(ctx, 840 + 58*Math.sin(.24*t), 220 + 85*Math.cos(.18*t), 200, '#36caff19')
  stars.forEach(([x,y], i) => {
    const pulse = (1 + Math.sin(i*2.4 + t*(.8 + i*.087))) / 2
    ctx.globalAlpha = .13 + .46 * pulse ** 3
    illuminate(ctx, x, y, 3, '#f6fdff')
    illuminate(ctx, x, y, 10, '#87dbff62')
  })
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  wicks.forEach(([x, y, height], i) => {
    const phase = t * (2.7 + i*.36) + i*4
    const heat = .62*Math.sin(phase) + .26*Math.sin(phase*2.4) + .12*Math.cos(phase*4.1)
    // Resample the existing flame around its wick. The opaque patch covers the
    // original tip even when the flame shortens, so there is only one flame.
    ctx.save()
    ctx.translate(x, y)
    ctx.transform(1, 0, .038*Math.sin(phase*.71) + .014*heat, 1 + .055*heat, 0, 0)
    ctx.drawImage(flames[i], -30, -height - 20)
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = .53 + .43*heat
    illuminate(ctx, x, y-height*.53, 116, '#ff86163a')
    ctx.translate(x + (i < 2 ? 120 : -120), 828)
    ctx.scale(1, .33)
    illuminate(ctx, 0, 0, 338, '#ff9d4245')
    ctx.restore()
  })
}

export default function LibraryLight() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const layer = canvas.current!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const art = new Image()
    let parts: ReturnType<typeof prepare> | undefined
    let frame = 0, last = 0, elapsed = 0, visible = false
    function draw(now: number) {
      if (now - last >= 1000 / 24) {
        elapsed += Math.min(64, now - last)
        last = now
        const ctx = layer.getContext('2d')
        if (!ctx) return
        parts ??= prepare(art)
        paint(ctx, art, parts, elapsed / 1000)
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (!visible || document.hidden || reduce.matches) return
      if (!art.src) art.src = '/hero.png'
      if (art.complete && art.naturalWidth) frame = requestAnimationFrame(draw)
    }
    art.onload = sync
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
    observer.observe(layer)
    reduce.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      art.onload = null
      observer.disconnect()
      cancelAnimationFrame(frame)
      reduce.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return <canvas ref={canvas} width={1713} height={969} aria-hidden="true" />
}
