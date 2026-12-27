import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChronicleArt } from './ChronicleArt'
import art from './ChronicleArt.module.css'

export default function RecordPage({ kind, name, metadata, actions, children }: {
  kind: 'lore' | 'others'
  name: string
  metadata?: string
  actions?: ReactNode
  children: ReactNode
}) {
  const title = kind === 'lore' ? 'Conhecimento' : 'Outros registros'
  return <main className="min-h-screen overflow-x-clip bg-[#e8dcc8] text-slate-800">
    <div className="mx-auto max-w-6xl px-6 pb-12">
      <header className={art.banner}>
        <ChronicleArt kind={kind} />
        <nav aria-label="Caminho da página" className="flex flex-wrap items-center gap-2 pt-6 text-sm">
          <Link href="/">Início</Link><span aria-hidden="true">›</span>
          <Link href={`/${kind}`}>{title}</Link><span aria-hidden="true">›</span>
          <span aria-current="page">{name}</span>
        </nav>
        <div className={art.head}>
          <h1 className="font-cinzel leading-tight text-balance wrap-anywhere text-[#ffe0a1]">{name}</h1>
          {metadata && <p className="mt-3 font-manuscript text-xl text-[#f5efe5] italic">{metadata}</p>}
          {actions && <div className="mt-5">{actions}</div>}
        </div>
      </header>
      <article className={art.record}>{children}</article>
      <Link className="mt-10 inline-block text-amber-900 hover:underline" href={`/${kind}`}>← {title}</Link>
    </div>
  </main>
}
