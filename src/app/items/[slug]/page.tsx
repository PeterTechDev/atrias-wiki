import {ShareEntry} from '@/components/ShareEntry'
import { itemSections } from '@/lib/itemSections'
import { getWikiSections } from '@/lib/wikiSections'
import { WikiSections } from '@/components/WikiSections'
import LinkedGallery from '@/components/LinkedGallery'
import { getCharacterMedia } from '@/lib/characterMedia'
import { WikiText } from '@/components/WikiText'
/**
 * Item Detail Page
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@iconify/react'
import { getEntityBySlug } from '@/db/queries/entities'
import type { ItemData } from '@/types/entities'
import { WikiContributionActions } from '@/components/WikiContributionActions'
import { WikiLastEdited } from '@/components/WikiLastEdited'
import { WikiFavoriteButton } from '@/components/WikiFavoriteButton'

export const dynamic = 'force-dynamic'

const rarityColors: Record<string, string> = {
  'Comum': 'bg-slate-600/20 text-slate-400',
  'Incomum': 'bg-green-600/20 text-green-400',
  'Raro': 'bg-blue-600/20 text-blue-400',
  'Epico': 'bg-purple-600/20 text-purple-400',
  'Lendario': 'bg-amber-600/30 text-amber-400',
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export default async function ItemPage({ params }: PageProps) {
  const { slug } = await params
  const entity = await getEntityBySlug('item', slug)

  if (!entity) {
    notFound()
  }

  const data = (entity.data ?? {}) as ItemData

  const item = {
    name: entity.name,
    type: data.type || 'Item',
    rarity: data.rarity || 'Comum',
    description: entity.description || '',
  }

  return (
    <main className="min-h-screen flex flex-col bg-[#e8dcc8]">


      {/* Breadcrumb */}
      <div className="max-w-6xl mx-auto px-6 py-4">
        <nav className="flex items-center gap-2 text-sm text-slate-600">
          <Link href="/" className="hover:text-amber-700">Home</Link>
          <span>›</span>
          <Link href="/items" className="hover:text-amber-700">Itens</Link>
          <span>›</span>
          <span className="text-slate-800">{item.name}</span>
        </nav>
      </div>

      {/* Content */}
      <div className="w-full max-w-6xl mx-auto px-6 pb-12">
        {/* Hero Section */}
        <div className="bg-[#0a1628] rounded-lg p-8 mb-8">
          <div className="flex flex-col items-start gap-6 sm:flex-row">
            <div className="w-20 h-20 rounded-lg bg-amber-900/30 flex items-center justify-center flex-shrink-0">
              <Icon icon="game-icons:swap-bag" className="w-10 h-10 text-amber-400" />
            </div>
            <div className="min-w-0 flex-1 break-words">
              <div className="flex flex-wrap gap-2 mb-2">
                <span className="text-xs bg-cyan-600/20 text-cyan-400 px-2 py-1 rounded">{item.type}</span>
                <span className={`text-xs px-2 py-1 rounded ${rarityColors[item.rarity] || rarityColors['Comum']}`}>{item.rarity}</span>
              </div>
              <h1 className="font-cinzel text-3xl sm:text-4xl text-amber-400 mb-2">{item.name}</h1><div className="my-4"><ShareEntry entity={entity}/></div>
              <div className="text-slate-300 font-crimson text-lg italic space-y-4">{(item.description || 'Um item misterioso aguardando para ser descoberto.').split('\n\n').map((p, i) => (<p key={i}><WikiText text={p} /></p>))}</div>
            </div>
          </div>
        </div>

        <div className="mb-8"><LinkedGallery data={entity.data} media={getCharacterMedia(entity.data ?? {}, entity.image)} name={entity.name} /></div>

        <WikiSections sections={itemSections(data, getWikiSections(entity.data ?? {}))} />

        <WikiLastEdited entity={entity} />
        <div className="mt-4 flex justify-end gap-2"><WikiFavoriteButton entityId={entity.id} /><WikiContributionActions collection="items" slug={slug} entityId={entity.id} enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} /></div>
      </div>

      {/* Footer */}
      <footer className="mt-auto bg-[#0a1628] text-white py-8 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-amber-400/60 font-crimson italic">
            "Todo artefato carrega a historia daqueles que o empunharam."
          </p>
          <p className="text-slate-500 text-sm mt-4">Wiki Atrias &copy; 2026</p>
        </div>
      </footer>
    </main>
  )
}
