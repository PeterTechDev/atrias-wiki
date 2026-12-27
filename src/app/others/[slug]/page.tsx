import {ShareEntry} from '@/components/ShareEntry'
import { WikiSections } from '@/components/WikiSections'
import LinkedGallery from '@/components/LinkedGallery'
import { getCharacterMedia } from '@/lib/characterMedia'
import { WikiText } from '@/components/WikiText'
import RecordPage from '@/components/RecordPage'
import { notFound } from 'next/navigation'
import { getEntityBySlug } from '@/db/queries/entities'
import { WikiContributionActions } from '@/components/WikiContributionActions'
import { WikiLastEdited } from '@/components/WikiLastEdited'

export const dynamic = 'force-dynamic'

export default async function OtherPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const entity = await getEntityBySlug('other', slug)
  if (!entity) notFound()
  return <RecordPage kind="others" name={entity.name} actions={<ShareEntry entity={entity}/>}>
    <div className="whitespace-pre-wrap"><WikiText text={entity.description || 'Registro sem descrição.'} /></div>
    <LinkedGallery data={entity.data} media={getCharacterMedia(entity.data ?? {}, entity.image)} name={entity.name} />
    <WikiSections data={entity.data ?? {}} />
    <WikiLastEdited entity={entity} />
    <div className="mt-4 flex justify-end"><WikiContributionActions collection="others" slug={slug} entityId={entity.id} enabled={process.env.WIKI_EDITING_ENABLED !== 'false'} /></div>
  </RecordPage>
}
