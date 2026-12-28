import { notFound } from 'next/navigation'
import { getWikiRequestDM } from '@/lib/wikiRequest'
import { getEntityBySlug } from '@/db/queries/entities'
import { AdminEntityForm } from '@/app/admin/_components/AdminEntityForm'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { collectionToEntityType, isAdminCollection } from '@/app/admin/_lib/entityTypes'

export default async function WikiEditEntityPage({ params }: { params: Promise<{ collection: string; slug: string }> }) {
  const { collection, slug } = await params
  if (!isAdminCollection(collection)) notFound()

  const entity = await getEntityBySlug(collectionToEntityType[collection], slug)
  if (!entity) notFound()

  return (
    <main className="min-h-screen bg-[#0a1628] px-2 pb-12 sm:px-6">
      <article className="mx-auto max-w-4xl">
        <Link className="inline-flex min-h-14 items-center gap-2 px-2 text-sm text-[#dbc28a] hover:underline" href={`/${collection}/${entity.slug}`}>
          <ArrowLeft size={16} /> Voltar à página
        </Link>
        <AdminEntityForm
          isDM={await getWikiRequestDM()}
          mode="edit"
          audience="member"
          collection={collection}
          enabled={process.env.WIKI_EDITING_ENABLED !== 'false'}
          initial={{ id: entity.id, type: entity.type, image: entity.image, name: entity.name, slug: entity.slug, description: entity.description ?? '', status: entity.status ?? 'published', revision: entity.revision, isSpoiler: entity.isSpoiler === true, data: (entity.data ?? {}) as Record<string, unknown> }}
        />
      </article>
    </main>
  )
}
