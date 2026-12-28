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
