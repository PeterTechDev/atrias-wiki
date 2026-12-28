import { ChronicleArt } from '@/components/ChronicleArt'
import art from '@/components/ChronicleArt.module.css'
import {ShareEntry} from '@/components/ShareEntry'
import { WikiSections } from '@/components/WikiSections'
import LinkedGallery from '@/components/LinkedGallery'
import { getCharacterMedia } from '@/lib/characterMedia'
import { WikiText } from '@/components/WikiText'
/**
 * Monster/Creature Detail Page
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@iconify/react'
import { getEntityBySlug } from '@/db/queries/entities'
import type { MonsterData } from '@/types/entities'
import { WikiContributionActions } from '@/components/WikiContributionActions'
import { WikiLastEdited } from '@/components/WikiLastEdited'
import { WikiFavoriteButton } from '@/components/WikiFavoriteButton'

export const dynamic = 'force-dynamic'

const dangerColors: Record<string, string> = {
  'Baixo': 'bg-green-600/20 text-green-400',
  'Medio': 'bg-yellow-600/20 text-yellow-400',
  'Alto': 'bg-orange-600/20 text-orange-400',
  'Extremo': 'bg-red-600/30 text-red-400',
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export default async function MonsterPage({ params }: PageProps) {
  const { slug } = await params
  const entity = await getEntityBySlug('monster', slug)

  if (!entity) {
    notFound()
  }

  const data = entity.data as MonsterData

  const monster = {
    name: entity.name,
    type: data.type || 'Criatura',
    size: data.size || '',
    habitat: data.environment?.[0] || '',
    dangerLevel: '',
    alignment: data.alignment || '',
    cr: data.cr || '',
    description: entity.description || '',
    abilities: data.abilities || [],
  }

  return (
    <main className="min-h-screen flex flex-col overflow-x-clip bg-[#e8dcc8]">


      <div className="w-full max-w-6xl mx-auto px-6 pb-12">
        <header className={art.banner}>
          <ChronicleArt kind="monsters" />
          <nav aria-label="Caminho da página" className="flex flex-wrap items-center gap-2 pt-6 text-sm">
            <Link href="/">Início</Link><span aria-hidden="true">›</span>
            <Link href="/monsters">Bestiário</Link><span aria-hidden="true">›</span>
            <span aria-current="page">{monster.name}</span>
          </nav>
          <div className={art.head}>
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="text-xs bg-red-900/30 text-red-200 px-2 py-1 rounded">{monster.type}</span>
              {monster.size && (
                <span className="text-xs bg-slate-600/20 text-slate-200 px-2 py-1 rounded">{monster.size}</span>
              )}
              {monster.dangerLevel && (
                <span className={`text-xs px-2 py-1 rounded ${dangerColors[monster.dangerLevel] || dangerColors['Medio']}`}>
                  Perigo: {monster.dangerLevel}
                </span>
              )}
            </div>
            <h1 className="font-cinzel text-[#ffe0a1] leading-tight text-balance wrap-anywhere">{monster.name}</h1>
            <div className="mt-5"><ShareEntry entity={entity}/></div>
          </div>
        </header>
        <article className={art.reading}>
          <div className="space-y-5">{(monster.description || 'Uma criatura misteriosa aguardando para ser documentada.').split('\n\n').map((p, i) => (<p key={i}><WikiText text={p} /></p>))}</div>
          {monster.habitat && (
            <p className="text-slate-700 text-sm mt-2">
              <Icon icon="game-icons:compass" className="w-4 h-4 inline mr-1" />
              Habitat: {monster.habitat}
            </p>
          )}
        </article>

        <div className="mb-8"><LinkedGallery data={entity.data} media={getCharacterMedia(entity.data ?? {}, entity.image)} name={entity.name} /></div>

        <WikiSections data={entity.data ?? {}} />

        <div className="flex flex-wrap gap-8 mb-8">
          {/* Main Content */}
          <div className="flex-1 min-w-0 basis-80 empty:hidden">
            {/* Abilities */}
            {monster.abilities.length > 0 && (
              <section className="bg-white/80 rounded-lg shadow-lg p-6">
                <h2 className="font-cinzel text-2xl text-slate-800 mb-4 flex items-center gap-2">
                  <Icon icon="game-icons:burning-meteor" className="w-6 h-6 text-red-700" />
                  Habilidades
                </h2>
                <ul className="space-y-2">
                  {monster.abilities.map((ability, i) => (
                    <li key={i} className="flex items-start gap-2 text-slate-700">
                      <Icon icon="game-icons:check-mark" className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <span className="font-crimson">{ability}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Sidebar */}
          <div className="grow">
            {/* Quick Info */}
            <div className="bg-white/80 rounded-lg shadow-lg p-6">
              <h3 className="font-cinzel text-lg text-slate-800 mb-4">Informações</h3>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-slate-600">Tipo</dt>
                  <dd className="text-slate-800 font-medium">{monster.type}</dd>
                </div>
                {monster.size && (
                  <div>
                    <dt className="text-slate-600">Tamanho</dt>
                    <dd className="text-slate-800 font-medium">{monster.size}</dd>
                  </div>
                )}
                {monster.alignment && (
                  <div>
                    <dt className="text-slate-600">Alinhamento</dt>
                    <dd className="text-slate-800 font-medium">{monster.alignment}</dd>
                  </div>
                )}
                {monster.cr && (
                  <div>
                    <dt className="text-slate-600">Nível de desafio</dt>
                    <dd className="text-slate-800 font-medium">{monster.cr}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>

        <WikiLastEdited entity={entity} />
        <div className="mt-4 flex flex-wrap justify-end gap-2"><WikiFavoriteButton entityId={entity.id} /><WikiContributionActions collection="monsters" slug={slug} entityId={entity.id} enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} /></div>
      </div>

      {/* Footer */}
      <footer className="mt-auto bg-[#0a1628] text-white py-8 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-amber-200 font-crimson italic">
            "Conhecer seu inimigo é o primeiro passo para sobreviver."
          </p>
          <p className="text-slate-300 text-sm mt-4">Wiki Átrias &copy; 2026</p>
        </div>
      </footer>
    </main>
  )
}
