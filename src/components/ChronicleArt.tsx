import { BookOpen, Skull, Feather, ScrollText } from 'lucide-react'
import s from './ChronicleArt.module.css'

type Kind = 'deities' | 'factions' | 'items' | 'monsters' | 'lore' | 'others'

export function Monogram({ name, kind }: { name: string; kind: Kind }) {
  const words = name.split(' ').filter(word => !['de','da','do','o'].includes(word.toLowerCase()))
  return <span className={s.seal} data-kind={kind} aria-hidden="true">
    {kind === 'lore' ? <ScrollText size="48%" strokeWidth={1.3}/> :
      kind === 'others' ? <Feather size="48%" strokeWidth={1.3}/> :
      kind === 'items' ? <BookOpen size="48%" strokeWidth={1.3}/> : kind === 'monsters' ? <Skull size="48%" strokeWidth={1.3}/> : words.slice(0,2).map(word => word[0]).join('')}
  </span>
}

export function ChronicleArt({ kind, name }: { kind: Kind; name?: string }) {
  return <div className={s.scene} data-kind={kind} aria-hidden="true">
    <div className={s.painting} />
    <svg className={s.ring} viewBox="0 0 400 400" stroke="currentColor" fill="none">
      <circle cx="200" cy="200" r="186"/>
      <circle cx="200" cy="200" r="175" strokeDasharray="1 8.16" strokeWidth="8"/>
      <circle cx="200" cy="200" r="164"/>
      {Array.from({length:12}, (_,i) => <path key={i} transform={`rotate(${i*30} 200 200)`} d="M200 1l5 13-5 13-5-13z" fill="currentColor"/>)}
    </svg>
    {name && <Monogram name={name} kind={kind} />}
  </div>
}
