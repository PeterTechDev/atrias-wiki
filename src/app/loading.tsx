'use client'

import { useContext } from 'react'
import { FromHome } from './NavigationOrigin'
import styles from './loading.module.css'

export default function Loading() {
  const sky = useContext(FromHome)
  return <main className={styles.paper} data-origin={sky ? 'sky' : 'paper'}>
    <span className="sr-only" role="status">Carregando página…</span>
    <svg aria-hidden="true" viewBox="0 0 300 112" className={styles.chart}>
      <path className={styles.trail} pathLength="1"
        d="M32 77 C68 48 82 90 111 51 S136 35 153 30 C193 15 178 78 220 68 Q253 57 268 75" />
      {sky && [[32,77],[153,30],[268,75]].map(([x,y]) =>
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle className={styles.drop} r="3.6" />
          <path className={styles.star} d="M0 -14 Q1 -1 11 0 Q1 1 0 14 Q-1 1 -11 0 Q-1 -1 0 -14Z" />
        </g>
      )}
    </svg>
  </main>
}