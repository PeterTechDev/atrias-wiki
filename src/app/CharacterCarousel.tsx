'use client'

import useEmblaCarousel from 'embla-carousel-react'
import { useEffect, useState, type ReactNode } from 'react'
import styles from './home.module.css'

export default function CharacterCarousel({ children }: { children: ReactNode }) {
  const [viewport, api] = useEmblaCarousel({
    loop: true, align: 'start', duration: 28,
    breakpoints: { '(prefers-reduced-motion: reduce)': { duration: 0 } },
  })
  const [available, setAvailable] = useState([false, false])
  useEffect(() => {
    if (!api) return
    const sync = () => setAvailable([api.canScrollPrev(), api.canScrollNext()])
    sync()
    api.on('select', sync).on('reInit', sync)
    return () => { api.off('select', sync).off('reInit', sync) }
  }, [api])

  useEffect(() => {
    if (!api) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const root = api.rootNode()
    const slides = api.slideNodes()

    function update() {
      if (motion.matches) return
      const viewport = root.getBoundingClientRect()
      if (!viewport.width) return
      // Measure the rendered positions so wrapping slides keep the same direction.
      const offsets = slides.map(slide => {
        const rect = slide.getBoundingClientRect()
        const distance = (viewport.left + viewport.width / 2 - rect.left - rect.width / 2) / viewport.width
        // A 136% wide image has 13.2% of its own width to spare on each side.
        return Math.max(-13, Math.min(13, distance * 36))
      })
      slides.forEach((slide, index) => {
        slide.style.setProperty('--portrait-offset', offsets[index] + '%')
      })
    }

    update()
    api.on('scroll', update).on('reInit', update)
    motion.addEventListener('change', update)
    return () => {
      api.off('scroll', update).off('reInit', update)
      motion.removeEventListener('change', update)
      slides.forEach(slide => slide.style.removeProperty('--portrait-offset'))
    }
  }, [api])

  return <>
    <div ref={viewport} className={styles.carouselViewport}>
      <div className={styles.characters}>{children}</div>
    </div>
    {available.some(Boolean) && <div className={styles.controls}>
      <button disabled={!available[0]} aria-label="Personagem anterior" onClick={() => api?.scrollPrev()}>←</button>
      <button disabled={!available[1]} aria-label="Próximo personagem" onClick={() => api?.scrollNext()}>→</button>
    </div>}
  </>
}
