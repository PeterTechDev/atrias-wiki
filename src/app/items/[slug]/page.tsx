import { ChronicleArt } from '@/components/ChronicleArt'
import art from '@/components/ChronicleArt.module.css'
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
    <main className="min-h-screen flex flex-col overflow-x-clip bg-[#e8dcc8]">


      <div className="w-full max-w-6xl mx-auto px-6 pb-12">
        <header className={art.banner}>
          <ChronicleArt kind="items" />
          <nav aria-label="Caminho da página" className="flex flex-wrap items-center gap-2 pt-6 text-sm">
            <Link href="/">Início</Link><span aria-hidden="true">›</span>
            <Link href="/items">Itens</Link><span aria-hidden="true">›</span>
            <span aria-current="page">{item.name}</span>
          </nav>
          <div className={art.head}>
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="text-xs bg-cyan-600/20 text-cyan-400 px-2 py-1 rounded">{item.type}</span>
              <span className={`text-xs px-2 py-1 rounded ${rarityColors[item.rarity] || rarityColors['Comum']}`}>{item.rarity}</span>
            </div>
            <h1 className="font-cinzel text-[#ffe0a1] leading-tight text-balance wrap-anywhere">{item.name}</h1>
            <div className="mt-5"><ShareEntry entity={entity}/></div>
          </div>
        </header>
        <article className={art.reading}>
          <div className="space-y-5">{(item.description || 'Um item misterioso aguardando para ser descoberto.').split('\n\n').map((p, i) => (<p key={i}><WikiText text={p} /></p>))}</div>
        </article>

        <div className="mb-8"><LinkedGallery data={entity.data} media={getCharacterMedia(entity.data ?? {}, entity.image)} name={entity.name} /></div>

        <WikiSections sections={itemSections(data, getWikiSections(entity.data ?? {}))} />

        <WikiLastEdited entity={entity} />
        <div className="mt-4 flex flex-wrap justify-end gap-2"><WikiFavoriteButton entityId={entity.id} /><WikiContributionActions collection="items" slug={slug} entityId={entity.id} enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} /></div>
      </div>

      {/* Footer */}
      <footer className="mt-auto bg-[#0a1628] text-white py-8 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-amber-200 font-crimson italic">
            "Todo artefato carrega a história daqueles que o empunharam."
          </p>
          <p className="text-slate-300 text-sm mt-4">Wiki Átrias &copy; 2026</p>
        </div>
      </footer>
    </main>
  )
}
