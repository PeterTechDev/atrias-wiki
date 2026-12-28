'use client'

import Image from 'next/image'
import { separate, pages } from './libraryLayers'
import { makeSky, firmament, constellation, ramp } from './librarySky'
import styles from './home.module.css'
import { useEffect, useRef } from 'react'

// Coordinates in the original painting. CSS crops both layers with center / cover.
const wicks = [
  [233, 710, 60],
  [356, 646, 82],
  [1297, 733, 46],
  [1466, 618, 76],
]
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
  const mask = ctx.createRadialGradient(0.5, 0.5, solid, 0.5, 0.5, 0.5)
  mask.addColorStop(0, 'white')
  mask.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 1, 1)
  return part
}

function prepare(art: HTMLImageElement) {
  return {
    ...separate(art),
    space: makeSky(art),
    flames: wicks.map(([x, y, h]) => fragment(art, x - 30, y - h - 20, 60, h + 36, 0.36)),
  }
}

function paint(
  ctx: CanvasRenderingContext2D,
  scene: ReturnType<typeof prepare>,
  t: number,
  progress: number,
  mx: number,
  my: number,
  width: number,
  height: number,
) {
  const { flames, room, desk, sheets, space } = scene
  const flight = ramp(0, 0.88, progress)
  firmament(ctx, space, t, flight, mx, my)
  ctx.save()
  ctx.translate(856 + mx * 5, 420 + my * 4)
  const retreat = 1 + flight * 1.54
  ctx.scale(retreat, retreat)
  ctx.drawImage(room, -856, -420)
  ctx.restore()
  constellation(ctx, space, t, flight, width, height)
  pages(ctx, sheets, t, flight, mx, my, width)
  ctx.save()
  ctx.translate(856 + mx * 9, 694 + my * 4 + 510 * ramp(0, 0.55, progress))
  ctx.scale(1 + flight * 0.56, 1 + flight * 0.56)
  ctx.translate(-856, -694)
  ctx.drawImage(desk, 0, 0)
  wicks.forEach(([x, y, height], i) => {
    const phase = t * (2.7 + i * 0.36) + i * 4
    const heat = 0.62 * Math.sin(phase) + 0.26 * Math.sin(phase * 2.4) + 0.12 * Math.cos(phase * 4.1)
    // Resample the existing flame around its wick. The opaque patch covers the
    // original tip even when the flame shortens, so there is only one flame.
    ctx.save()
    ctx.translate(x, y)
    ctx.transform(1, 0, 0.038 * Math.sin(phase * 0.71) + 0.014 * heat, 1 + 0.055 * heat, 0, 0)
    ctx.drawImage(flames[i], -30, -height - 20)
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.53 + 0.43 * heat
    illuminate(ctx, x, y - height * 0.53, 116, '#ff86163a')
    ctx.translate(x + (i < 2 ? 120 : -120), 828)
    ctx.scale(1, 0.33)
    illuminate(ctx, 0, 0, 338, '#ff9d4245')
    ctx.restore()
  })
  ctx.restore()
}

export default function LibraryLight() {
  const painting = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const layer = canvas.current!
    const stage = layer.parentElement!.parentElement!
    const hero = stage.parentElement!
    const arrow = hero.querySelector<HTMLElement>('a[href="#arquivos"]')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const art = painting.current!
    let active = true
    art.decode().catch(() => {}).then(() => {
      if (active) hero.dataset.ready = 'true'
    })
    const ctx = layer.getContext('2d')
    if (!ctx) return () => { active = false }
    let parts: ReturnType<typeof prepare> | undefined
    let frame = 0,
      last = 0,
      elapsed = 0,
      visible = false
    let mx = 0,
      my = 0,
      tx = 0,
      ty = 0,
      previous = -1
    const pointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      tx = 1 - (2 * event.clientX) / window.innerWidth
      ty = 1 - (2 * event.clientY) / window.innerHeight
    }
    const reset = () => {
      tx = ty = 0
    }
    function draw(now: number) {
      if (!ctx) return
      const rect = stage.getBoundingClientRect()
      const h = layer.clientHeight,
        w = layer.clientWidth
      if (!w || !h) return
      const progress = Math.max(0, -rect.top / h)
      if (progress !== previous || now - last >= 1000 / 30 - 1) {
        const dt = Math.min(66, now - last)
        elapsed += dt
        last = now
        if (arrow && previous !== progress) {
          arrow.style.setProperty('--hint', String(1 - ramp(0.05, 0.24, progress)))
          arrow.style.pointerEvents = progress >= 0.24 ? 'none' : ''
        }
        previous = progress
        const ease = 1 - Math.exp(-dt / 220)
        mx += (tx - mx) * ease
        my += (ty - my) * ease
        const cover = Math.max(w / 1713, h / 969)
        parts ??= prepare(art)
        const width = w / cover,
          height = h / cover
        const pixelWidth = Math.round(width),
          pixelHeight = Math.round(height)
        if (layer.width !== pixelWidth || layer.height !== pixelHeight) {
          layer.width = pixelWidth
          layer.height = pixelHeight
        }
        ctx.setTransform(1, 0, 0, 1, (pixelWidth - 1713) / 2, (pixelHeight - 969) / 2)
        paint(ctx, parts, elapsed / 1000, progress, mx, my, width, height)
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (reduce.matches && arrow) {
        arrow.style.pointerEvents = ''
        previous = -1
      }
      if (!visible || document.hidden || reduce.matches) return
      if (art.complete && art.naturalWidth) frame = requestAnimationFrame(draw)
    }
    art.addEventListener('load', sync)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(stage)
    hero.addEventListener('pointermove', pointer)
    hero.addEventListener('pointerleave', reset)
    reduce.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      art.removeEventListener('load', sync)
      observer.disconnect()
      cancelAnimationFrame(frame)
      hero.removeEventListener('pointermove', pointer)
      hero.removeEventListener('pointerleave', reset)
      reduce.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    <div className={styles.stage} aria-hidden="true">
      <div className={styles.scene}>
        <Image ref={painting} src="/library.webp" alt="" fill preload unoptimized style={{ objectFit: 'cover' }} />
        <canvas ref={canvas} width={1713} height={969} />
      </div>
    </div>
  )
}
