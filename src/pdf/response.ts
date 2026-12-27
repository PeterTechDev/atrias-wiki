import {and,eq,isNull} from 'drizzle-orm'
import {db} from '@/db'
import {entities} from '@/db/schema'
import {entityTypeToCollection} from '@/app/admin/_lib/entityTypes'
import {entityVisibility} from '@/lib/wikiPermissions'

import {publicText} from '@/lib/shareEntry'
import {characterPdf,type Sheet} from './character'

export const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})

// Never resolve labels with the viewer's permissions (including DM sessions).
export async function publicReferences(){
  const visible=await db.select({type:entities.type,slug:entities.slug})
    .from(entities).where(and(eq(entities.status,'published'),isNull(entities.archivedAt),entityVisibility(false)))
  const refs=new Set<string>()
  for(const row of visible){
    refs.add('/'+entityTypeToCollection[row.type]+'/'+row.slug)
    if(row.type==='place')refs.add('/map?place='+row.slug)
  }
  return refs
}

export async function sendSheet(sheet:Sheet,filename:string,refs:Set<string>){
  const clean=(value:unknown)=>typeof value==='string'?publicText(value,refs):''
  try{
    const bytes=await characterPdf({...sheet,name:clean(sheet.name),subtitle:clean(sheet.subtitle),
      facts:sheet.facts.map(([label,value])=>[label,clean(value)]),
      sections:sheet.sections.map(s=>({title:clean(s.title),content:clean(s.content)})).filter(s=>s.content.trim())})
    return new Response(new Uint8Array(bytes),{headers:{'Cache-Control':'private, no-store','Content-Type':'application/pdf',
      'Content-Disposition':'attachment; filename="'+filename+'.pdf"'}})
  }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
}