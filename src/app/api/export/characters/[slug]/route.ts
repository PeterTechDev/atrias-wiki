import {sendSheet,publicReferences} from '@/pdf/response'
import {getEntityBySlug} from '@/db/queries/entities'
import {fullArtwork} from '@/lib/artwork'
import {getCharacterPortrait} from '@/lib/characterMedia'
import {publicPart} from '@/lib/shareEntry'
import {getWikiSections} from '@/lib/wikiSections'
import {labelCharacterStatus} from '@/lib/uiLabels'
import {canShareCharacter,characterUrl} from '@/lib/shareCharacter'
import type {CharacterData} from '@/types/entities'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
  if(!/^[a-z0-9-]{1,160}$/.test(slug))return missing()
  // Always use the public reader, even if a DM is signed in.
  const entity=await getEntityBySlug('character',slug,false)
  if(!entity||!canShareCharacter(entity))return missing()
  const data=(entity.data??{}) as CharacterData
  const facts=[
    ['Categoria',data.category==='NPC'?'NPC':data.category==='Player'?'Personagem de jogador':null],
    ['Raça',data.race],['Estado',labelCharacterStatus(data.status)],['Alinhamento',data.alignment],['Afiliação',data.affiliation],
  ].filter(row=>row[1])
  const sections=[{title:'História',content:entity.description||''},...getWikiSections(entity.data||{}).filter(publicPart)]
  for(const [title,rows] of [['Habilidades',data.abilities],['Fraquezas',data.weaknesses],['Hierarquia',data.hierarchy]] as const){
    if(rows?.length)sections.push({title,content:rows.join('\n')})
  }
  const c=data.combat
  if(c){
    const lines=[c.ac!=null&&'Classe de armadura: '+c.ac,c.hp&&'Pontos de vida: '+c.hp,c.speed&&'Deslocamento: '+c.speed,...(c.attacks||[])].filter(Boolean)
    if(lines.length)sections.push({title:'Combate',content:lines.join('\n')})
  }
  const portrait=getCharacterPortrait({...data,media:Array.isArray(data.media)?data.media.filter(publicPart):undefined},entity.image)
  const payload={name:entity.name,url:characterUrl(slug),facts,subtitle:[data.class,...(data.titles||[])].filter(Boolean).join(' · '),
    portrait:portrait?fullArtwork(portrait).src:undefined,focus:portrait?.focus,
    sections}
  return sendSheet(payload,slug,await publicReferences())
}
