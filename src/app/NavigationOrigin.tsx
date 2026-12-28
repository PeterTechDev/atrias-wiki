'use client'

import { useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import styles from './loading.module.css'

function Sigil() {
  return <svg viewBox="-120 -120 240 240" fill="none" stroke="currentColor">
    <circle r="99" opacity=".55" />
    <circle r="87" opacity=".4" />
    <circle className={styles.ticks} r="93" pathLength="360" strokeDasharray="1 4" strokeWidth="4" />
    {Array.from({ length: 12 }, (_, i) =>
      <path key={i} transform={`rotate(${i * 30})`} d="M0 -109L3 -99L0 -89L-3 -99Z" fill={i % 3 ? '#102338' : 'currentColor'} />
    )}
    <g className={styles.light}>
      <circle r="87" pathLength="100" strokeDasharray="9 41" strokeWidth="2" />
      {[-87, 87].map(x => <circle key={x} cx={x} r="2.5" fill="currentColor" />)}
    </g>
    <path className={styles.star} fill="currentColor" d="M0 -46Q3 -4 32 0Q3 4 0 46Q-3 4 -32 0Q-3 -4 0 -46Z" />
  </svg>
}

export default function NavigationOrigin({ children }: { children: ReactNode }) {
  const path = usePathname()
  const [route, setRoute] = useState({ path, navigating: false })
  if (route.path !== path) setRoute({ path, navigating: true })

  return <>
    {children}
    {route.navigating && <div key={path} className={styles.veil} aria-hidden="true"
      onAnimationEnd={event => {
        if (event.target === event.currentTarget) setRoute({ path, navigating: false })
      }}>
      <Sigil />
    </div>}
  </>
}
