/**
 * Campaign page (chapter list)
 */

import { Chronicle } from '@/components/Chronicle'
import motion from '@/components/Chronicle.module.css'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@iconify/react'
import { getCampaignBySlug, getVisibleSessionLogsForCampaign } from '@/db/queries/sessionLogs'

interface PageProps {
  params: Promise<{ campaign: string }>
}

function formatDate(date: unknown) {
  if (!date) return null
  try {
    // drizzle date('...') returns string (YYYY-MM-DD) with node-postgres
    const d = typeof date === 'string' ? new Date(date) : new Date(String(date))
    if (Number.isNaN(d.getTime())) return null
    return d.toLocaleDateString('pt-BR')
  } catch {
    return null
  }
}

export default async function CampaignPage({ params }: PageProps) {
  const { campaign: slug } = await params

  const campaign = await getCampaignBySlug(slug)
  if (!campaign) notFound()

  const chapters = await getVisibleSessionLogsForCampaign(campaign.id)

  return (
    <main className="min-h-screen flex flex-col bg-[#e8dcc8]">


      <Chronicle title={campaign.name} path={[{label:'Sessões',href:'/sessions'}]} image={campaign.image || '/images/places/abrigo-de-solaria.png'}>
        {campaign.description && <p>{campaign.description}</p>}
      </Chronicle>
      <div className={motion.shelf}>
        <div className={motion.index}>
          <h2>Capítulos ({chapters.length})</h2>
          {chapters.length === 0 ? (
            <div className="p-8 text-slate-600 font-crimson">
              Nenhum capítulo publicado ainda.
            </div>
          ) : (
            <div className="divide-y divide-amber-200/50">
              {chapters.map((ch) => {
                const played = formatDate(ch.datePlayed)
                const badgeClass =
                  ch.status === 'published'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'

                return (
                  <Link
                    key={ch.id}
                    href={`/sessions/${campaign.slug}/${ch.chapterNumber}`}
                    className={`wiki-card ${motion.chapter}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="font-crimson font-semibold text-lg text-slate-800 group-hover:text-amber-800 transition-colors wrap-anywhere">
                          {ch.title.startsWith(`Capítulo ${ch.chapterNumber} — `) ? ch.title : `Capítulo ${ch.chapterNumber} — ${ch.title}`}
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                          {played && (
                            <span className="flex items-center gap-1">
                              <Icon icon="game-icons:calendar" className="w-3 h-3" />
                              {played}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`text-xs px-2 py-1 rounded-full ${badgeClass}`}>
                          {ch.status === 'published' ? 'publicado' : 'rascunho'}
                        </span>
                        <Icon
                          icon="game-icons:arrow-scope"
                          className="w-5 h-5 text-amber-700/50 group-hover:text-amber-700 transition-colors"
                        />
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-auto bg-[#0a1628] text-white py-8 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-amber-200 font-crimson italic">
            &quot;Os pergaminhos não mentem — apenas aguardam a leitura.&quot;
          </p>
          <p className="text-slate-300 text-sm mt-4">Wiki Átrias © 2026</p>
        </div>
      </footer>
    </main>
  )
}
