'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import WikiImage from '@/components/WikiImage'
import styles from './home.module.css'

type Stop = { slug: string; name: string; coords: number[]; intro: string }

function position([x, y]: number[]) {
  return { left: `${100 * x / 8192}%`, top: `${100 * y / 7842}%` }
}

function center([x, y]: number[]) {
  return `translate3d(${-100 * x / 8192}%, ${-100 * y / 7842}%, 0)`
}

export default function HomeAtlas({ stops }: { stops: Stop[] }) {
  const map = useRef<HTMLDivElement>(null)
  const chapters = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const list = chapters.current!
    const sheet = map.current!
    const links = Array.from(list.children)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const narrow = matchMedia('(max-width: 760px)')
    let frame = 0
    function draw() {
      frame = 0
      const bounds = list.getBoundingClientRect()
      if (bounds.top > innerHeight || bounds.bottom < 0) return
      const line = innerHeight * (narrow.matches ? 0.69 : 0.5)
      const offsets = links.map(link => {
        const rect = link.getBoundingClientRect()
        return rect.top + rect.height / 2 - line
      })
      const next = offsets.findIndex(offset => offset >= 0)
      const end = next < 0 ? stops.length - 1 : next
      const start = next <= 0 ? end : end - 1
      const progress = end === start ? 0 : -offsets[start] / (offsets[end] - offsets[start])
      // Hold on each marker while its entry passes the reading line.
      const t = Math.min(1, Math.max(0, (progress - 0.22) / 0.56))
      const amount = reduced.matches ? Math.round(t) : t * t * (3 - 2 * t)
      const from = stops[start].coords
      const to = stops[end].coords
      sheet.style.transform = center(from.map((v, i) => v + (to[i] - v) * amount))
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(list)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reduced.addEventListener('change', schedule)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reduced.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
    }
  }, [stops])

  return <div className={styles.placeList}>
    <div className={styles.viewport} aria-hidden="true">
      <div className={styles.sheet} ref={map} style={{ transform: center(stops[0].coords) }}>
        <WikiImage src="/images/maps/home-atlas.webp" width={3840} height={3676} loading="lazy" alt="" />
        {stops.map((stop, i) => <span className={styles.pin} key={stop.slug} style={position(stop.coords)}><span>{i + 1}</span></span>)}
      </div>
    </div>
    <div ref={chapters}>
      {stops.map((stop, i) => <Link key={stop.slug} className={`wiki-card ${styles.place}`} href={`/places/${stop.slug}`}>
        <div className={styles.placeText}>
          <span className={styles.step}>0{i + 1} / 0{stops.length}</span>
          <h3>{stop.name}</h3>
          <p>{stop.intro}</p>
          <span className={styles.readLink}>Conhecer {stop.name} <ArrowRight aria-hidden="true" /></span>
        </div>
      </Link>)}
    </div>
  </div>
}
