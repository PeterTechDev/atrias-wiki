import {getCampaignBySlug,getVisibleSessionLogByCampaignAndChapter} from '@/db/queries/sessionLogs'
import {getEntityBySlug} from '@/db/queries/entities'
import {publicChapter,publicEntry,publicUrl,sessionMatches,validSlug} from '@/lib/shareEntry'
import {lines} from '@/pdf/entry'
import {missing,publicReferences,sendSheet} from '@/pdf/response'

export const runtime='nodejs'
export const dynamic='force-dynamic'

export async function GET(_request:Request,{params}:{params:Promise<{campaign:string;chapter:string}>}){
  const {campaign,chapter}=await params
  if(!validSlug(campaign)||!validSlug(chapter))return missing()
  const base={heading:'Sessões',url:publicUrl('sessions',chapter,campaign)}
  const filename=campaign+'-'+chapter
  const date=(value:unknown)=>lines(value).split('-').reverse().join('/')
  if(/^\d{1,9}$/.test(chapter)){
    const group=await getCampaignBySlug(campaign)
    if(!group)return missing()
    const log=await getVisibleSessionLogByCampaignAndChapter(group.id,Number(chapter))
    if(!log||!publicChapter(log,chapter))return missing()
    return sendSheet({...base,name:log.title,subtitle:group.name+' · Capítulo '+chapter,
      facts:[['Data',date(log.datePlayed)]],sections:[
        {title:'Narração',content:log.narration||''},{title:'Eventos',content:lines(log.keyEvents)}
      ]},filename,await publicReferences())
  }
  const session=await getEntityBySlug('session',chapter,false)
  const data=session?.data??{}
  if(!session||!publicEntry(session)||!sessionMatches(data,campaign,chapter))return missing()
  return sendSheet({...base,name:session.name,subtitle:'Sessão '+data.sessionNumber,
    facts:[['Data',date(data.playDate)]],sections:[
      {title:'Resumo',content:session.description||''},{title:'Eventos',content:lines(data.keyEvents)},
      {title:'Citações',content:lines(data.quotes)},{title:'Desfecho',content:lines(data.cliffhanger)}
    ]},filename,await publicReferences())
}