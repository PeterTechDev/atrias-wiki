import {
  BookOpen,
  Shield,
  Users,
  Sun,
  MapPin,
  ScrollText,
  UserRound,
  PawPrint,
  Feather,
  ArrowRight,
} from 'lucide-react'
import { labels, pageUrl, slugify, reference, type Kind, type Change, type Entry } from '@/lib/thaveus'
import styles from './page.module.css'

export const guides = {
  item: [Shield, 'Escudo de Elon', 'Como é esse objeto? Quem o forjou e que poder ou limite ele tem?'],
  character: [UserRound, 'Idris', 'Quem é essa pessoa? Conte de onde veio, o que deseja ou o que mudou.'],
  deity: [Sun, 'Nome da divindade', 'Sobre o que reina? Como os devotos a reconhecem e prestam culto?'],
  place: [MapPin, 'Nome do lugar', 'Onde fica? O que um viajante notaria ao chegar?'],
  faction: [Users, 'Nome da facção', 'Quem faz parte dela? O que os une e quem se opõe a eles?'],
  monster: [PawPrint, 'Nome da criatura', 'Onde vive? Como reconhecer seus rastros e seus poderes?'],
  lore: [ScrollText, 'Título do verbete', 'O que se sabe? Que parte ainda é lenda ou motivo de disputa?'],
  other: [Feather, 'Título da página', 'O que merece ser lembrado sobre esse assunto?'],
} as const
export type Subject = Kind | 'session'
export function Desk({ choose }: { choose: (s: Subject) => void }) {
  return (
    <>
      <div className={styles.shelves}>
        {(Object.keys(guides) as Kind[]).map((k) => {
          const Icon = guides[k][0]
          return (
            <button key={k} onClick={() => choose(k)}>
              <Icon size={20} />
              {k === 'item' ? 'Item mágico' : labels[k]}
            </button>
          )
        })}
        <button className={styles.primary} onClick={() => choose('session')}>
          <BookOpen size={20} />
          Relato de sessão <ArrowRight size={17} />
        </button>
      </div>
    </>
  )
}

export function Lookup({
  kind,
  name,
  entries,
  choose,
}: {
  kind: Kind
  name: string
  entries: Entry[]
  choose: (target: Change) => void
}) {
  const key = slugify(name)
  if (!key) return <small>Vou consultar as fichas públicas pelo nome. Você decide qual página abrir.</small>
  const exact = (e: Entry) => slugify(e.name) === key || slugify(e.slug) === key
  const words = key.split('-').filter((w) => w.length >= 4)
  const score = (e: Entry) =>
    exact(e)
      ? 100
      : slugify(e.name).includes(key) || e.slug.includes(key)
        ? 50
        : words.filter((w) => slugify(e.name).split('-').includes(w)).length
  const matches = entries
    .filter((e) => exact(e) || (e.type === kind && score(e) > 0))
    .sort((a, b) => score(b) - score(a) || Number(b.type === kind) - Number(a.type === kind))
  const taken = matches.some(exact)
  return (
    <div aria-live="polite">
      <p>
        {taken
          ? 'Já tenho esse nome nos meus livros. Deseja acrescentar algo?'
          : matches.length
            ? 'Encontrei nomes parecidos. É uma destas fichas?'
            : 'Não encontrei esse nome no índice público.'}
      </p>
      {matches.slice(0, 5).map((e) => (
        <div key={e.id} className={styles.record}>
          <div className={styles.row}>
            <a href={pageUrl(e.type, e.slug)} target="_blank" rel="noreferrer">
              {e.name} ↗
            </a>
            <small>{labels[e.type]}</small>
            <button onClick={() => choose({ ...reference(e), action: 'append' })}>Atualizar {e.name}</button>
          </div>
        </div>
      ))}
      {matches.length > 5 && (
        <small>Mostrando 5 de {matches.length}. Escreva mais do nome para refinar.</small>
      )}
      {taken ? (
        <small>Se for outra página, diferencie o nome acima.</small>
      ) : (
        <button
          className={styles.primary}
          onClick={() =>
            choose({ type: kind, name: name.trim(), id: null, revision: null, note: '', action: 'create' })
          }
        >
          Criar “{name.trim()}”
        </button>
      )}
    </div>
  )
}
