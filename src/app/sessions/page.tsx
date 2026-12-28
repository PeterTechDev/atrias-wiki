/**
 * Campaign list page (Session Logs)
 */

export const dynamic = 'force-dynamic'

import { Chronicle } from '@/components/Chronicle'
import motion from '@/components/Chronicle.module.css'
import Link from 'next/link'
import { Icon } from '@iconify/react'
import { getCampaignsWithCounts } from '@/db/queries/sessionLogs'

export default async function SessionsCampaignsPage() {
  const campaigns = await getCampaignsWithCounts()

  return (
    <main className="min-h-screen flex flex-col bg-[#e8dcc8]">


      <Chronicle title="Crônicas das Sessões" chapter="Sessões">
        <p>Campanhas e capítulos publicados</p>
        <Link href="/sessions/new" className={motion.action}>Nova sessão</Link>
      </Chronicle>
      <div className={motion.shelf}>
        {campaigns.length === 0 ? (
          <div className="text-center py-12 bg-white/80 rounded-lg shadow-lg">
            <Icon icon="game-icons:empty-hourglass" className="w-16 h-16 text-slate-400 mx-auto mb-4" />
            <p className="text-xl text-slate-600">Nenhuma campanha cadastrada ainda</p>
          </div>
        ) : (
          <div className={motion.books}>
            {campaigns.map((c) => (
              <Link
                key={c.id}
                href={`/sessions/${c.slug}`}
                className={`wiki-card ${motion.book}`}
              >
                <div
                  className={motion.jacket}
                  style={
                    c.image
                      ? {
                          backgroundImage: `url('${c.image}')`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : { backgroundImage: "url('/images/places/abrigo-de-solaria.png')" }
                  }
                />
                <div className="p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-crimson font-semibold text-xl text-slate-800 group-hover:text-amber-800 transition-colors">
                      {c.name}
                    </h2>
                    <span className="shrink-0 text-sm text-amber-900">
                      {c.sessionCount} capítulo{c.sessionCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {c.description && (
                    <p className="mt-3 text-slate-600 font-crimson text-xl">{c.description}</p>
                  )}

                  <div className="mt-4 flex items-center gap-2 text-amber-700 font-semibold">
                    <span>Ler campanha</span>
                    <Icon icon="game-icons:arrow-scope" className="w-5 h-5 opacity-60 group-hover:opacity-100" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-auto bg-[#0a1628] text-white py-8 px-6">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-amber-200 font-crimson italic">
            &quot;Cada sessão é um capítulo. Cada decisão, uma linha na história de Átrias.&quot;
          </p>
          <p className="text-slate-300 text-sm mt-4">Wiki Átrias © 2026</p>
        </div>
      </footer>
    </main>
  )
}
