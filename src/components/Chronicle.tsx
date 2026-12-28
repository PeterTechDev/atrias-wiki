import Link from 'next/link'
import type { ReactNode } from 'react'
import s from './Chronicle.module.css'

export function Chronicle({ title, path, image, children, chapter, time = false }: {
  title: string
  path?: { label: string; href: string }[]
  image?: string | null
  children?: ReactNode
  chapter?: string
  time?: boolean
}) {
  return <header className={s.hero} data-time={time}>
    <div aria-hidden="true" className={s.paint} style={{backgroundImage: image ? `url("${image}")` : undefined}} />
    <svg aria-hidden="true" className={s.clock} viewBox="0 0 400 400" fill="none" stroke="currentColor">
      <circle cx="200" cy="200" r="188"/><circle cx="200" cy="200" r="176" strokeDasharray="1 8.215" strokeWidth="9"/>
      <circle cx="200" cy="200" r="164"/>
      {Array.from({length:12},(_,i)=><path key={i} transform={`rotate(${i*30} 200 200)`} d="M200 1l4 11-4 11-4-11zM200 35v9" fill="currentColor"/>)}
      {time && <g><path d="M200 48l4 152-4 14-4-14zM200 200l-87-55 90 49z" fill="currentColor"/><circle cx="200" cy="200" r="8" fill="#0a1628"/></g>}
    </svg>
    <div className={s.wrap}>
      <nav aria-label="Caminho da página"><Link href="/">Início</Link>
        {path?.map(item=><Link key={item.href} href={item.href}>{item.label}</Link>)}
        <span aria-current="page">{chapter || title}</span>
      </nav>
      <div className={s.text}>
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  </header>
}
