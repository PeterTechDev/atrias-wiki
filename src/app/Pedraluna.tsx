'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'
import styles from './home.module.css'

// Positions are in the engraving's 2172 × 724 coordinate system.
const width = 2172
const shore = 568
const depth = 724 - shore
const axle = 1220
const radius = 80

export default function Pedraluna() {
  const landscape = useRef<HTMLImageElement>(null)
  const wheel = useRef<HTMLImageElement>(null)
  const lake = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const picture = landscape.current!
    const rotor = wheel.current!
    const canvas = lake.current!
    const water = canvas.getContext('2d', { alpha: false })
    const buffer = document.createElement('canvas')
    buffer.width = width
    buffer.height = depth
    const reflection = buffer.getContext('2d')
    if (!water || !reflection) return

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let ready = false
    let frame = 0
    let previous = 0
    let elapsed = 0

    function paint(seconds: number) {
      const angle = seconds * Math.PI / 18
      rotor.style.transform = 'rotate(' + angle + 'rad)'
      // Only recompose the narrow area beneath the paddles.
      reflection!.drawImage(picture, axle - radius, shore, 160, depth, axle - radius, 0, 160, depth)
      reflection!.save()
      reflection!.globalAlpha = 0.46
      reflection!.translate(axle, 61)
      reflection!.scale(1, -0.91)
      reflection!.rotate(angle)
      reflection!.drawImage(rotor, -radius, -radius, 160, 160)
      reflection!.restore()

      // Horizontal ripple bands grow wider toward the viewer.
      for (let y = 0; y < depth; y += 2) {
        const strength = Math.min(1, y / 12) * (1.8 + y * 0.029)
        const dx = strength * (Math.sin(y * .31 + seconds * 1.6) + .65 * Math.sin(y * .79 - seconds * 2.1))
        water!.drawImage(buffer, 12 + dx, y, width - 24, 2, 0, y, width, 2)
      }
      canvas.hidden = false
    }

    function tick(now: number) {
      if (now - previous >= 40) {
        if (previous) elapsed += Math.min(100, now - previous)
        previous = now
        paint(elapsed / 1000)
      }
      frame = requestAnimationFrame(tick)
    }

    function sync() {
      cancelAnimationFrame(frame)
      previous = 0
      if (!visible || !ready || document.hidden) return
      if (motion.matches) paint(0)
      else frame = requestAnimationFrame(tick)
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(picture)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    let disposed = false
    Promise.all([picture.decode(), rotor.decode()]).then(() => {
      if (disposed) return
      reflection.drawImage(picture, 0, shore, width, depth, 0, 0, width, depth)
      ready = true
      sync()
    }).catch(() => { /* The static image and wheel remain available. */ })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return <div role="img" aria-label="Pedraluna, com a ponte de pedra e o moinho à beira da água" className={styles.landscape}>
    <div className={styles.engraving}>
      <Image ref={landscape} src="/pedraluna.webp" width={2172} height={724} unoptimized alt="" />
      <Image ref={wheel} className={styles.wheel} src="/roda-pedraluna.svg" width={160} height={160} unoptimized alt="" />
      <canvas ref={lake} hidden width={width} height={depth} />
    </div>
    <Image className={styles.inscription} src="/pedraluna-inscricao.svg" width={230} height={70} unoptimized alt="" />
  </div>
}