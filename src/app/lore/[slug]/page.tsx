import {ShareEntry} from '@/components/ShareEntry'
import { WikiSections } from '@/components/WikiSections'
import LinkedGallery from '@/components/LinkedGallery'
import { getCharacterMedia } from '@/lib/characterMedia'
import { WikiText } from '@/components/WikiText'
/**
 * Lore Detail Page
 */

import RecordPage from '@/components/RecordPage'
import { notFound } from 'next/navigation'
import { Icon } from '@iconify/react'
import { getEntityBySlug } from '@/db/queries/entities'
import type { LoreData } from '@/types/entities'
import { WikiContributionActions } from '@/components/WikiContributionActions'
import { WikiLastEdited } from '@/components/WikiLastEdited'
import { WikiFavoriteButton } from '@/components/WikiFavoriteButton'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ slug: string }>
}

export default async function LorePage({ params }: PageProps) {
  const { slug } = await params
  const entity = await getEntityBySlug('lore', slug)

  if (!entity) {
    notFound()
  }

  const data = (entity.data ?? {}) as LoreData

  const lore = {
    name: entity.name,
    category: data.category || 'História',
    era: data.era || '',
    description: entity.description || '',
    dogma: data.dogma || [],
    proverbs: data.proverbs || [],
    significance: data.significance || '',
  }

  return (
    <RecordPage kind="lore" name={lore.name} metadata={[lore.category, lore.era].filter(Boolean).join(' · ')}
      actions={<ShareEntry entity={entity}/>}>
      <div className="space-y-5">
        {(lore.description || 'Conhecimento antigo aguardando para ser revelado.').split('\n\n').map((p, i) => <p key={i}><WikiText text={p} /></p>)}
      </div>
        <div className="mb-8"><LinkedGallery data={entity.data} media={getCharacterMedia(entity.data ?? {}, entity.image)} name={entity.name} /></div>

        <WikiSections data={entity.data ?? {}} />

        <div className="flex flex-wrap gap-8">
          {/* Main Content */}
          <div className="flex-1 basis-96 min-w-0 space-y-6 empty:hidden">
            {/* Dogma */}
            {lore.dogma.length > 0 && (
              <section className="bg-white/80 rounded-lg shadow-lg p-6">
                <h2 className="font-cinzel text-2xl text-slate-800 mb-4 flex items-center gap-2">
                  <Icon icon="game-icons:book-aura" className="w-6 h-6 text-amber-700" />
                  Dogma
                </h2>
                <ul className="space-y-3">
                  {lore.dogma.map((d, i) => (
                    <li key={i} className="text-slate-700 font-crimson italic border-l-4 border-amber-600 pl-4">
                      “{d}”
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Proverbs */}
            {lore.proverbs.length > 0 && (
              <section className="bg-white/80 rounded-lg shadow-lg p-6">
                <h2 className="font-cinzel text-2xl text-slate-800 mb-4 flex items-center gap-2">
                  <Icon icon="game-icons:quill-ink" className="w-6 h-6 text-amber-700" />
                  Provérbios
                </h2>
                <div className="grid gap-3">
                  {lore.proverbs.map((p, i) => (
                    <p key={i} className="text-slate-600 font-crimson text-sm bg-amber-50 rounded p-3">
                      “{p}”
                    </p>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Sidebar */}
          <div className="grow basis-60">
            {/* Quick Info */}
            <div className="bg-white/80 rounded-lg shadow-lg p-6">
              <h3 className="font-cinzel text-lg text-slate-800 mb-4">Informações</h3>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-slate-500">Categoria</dt>
                  <dd className="text-slate-800 font-medium">{lore.category}</dd>
                </div>
                {lore.era && (
                  <div>
                    <dt className="text-slate-500">Era</dt>
                    <dd className="text-slate-800 font-medium">{lore.era}</dd>
                  </div>
                )}
                {lore.significance && (
                  <div>
                    <dt className="text-slate-500">Significância</dt>
                    <dd className="text-slate-800 font-medium">{lore.significance}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>

        <WikiLastEdited entity={entity} />
        <div className="mt-4 flex flex-wrap justify-end gap-2"><WikiFavoriteButton entityId={entity.id} /><WikiContributionActions collection="lore" slug={slug} entityId={entity.id} enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} /></div>
    </RecordPage>
  )
}
