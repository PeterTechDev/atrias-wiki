import assert from 'node:assert/strict'
import {entrySheet} from '../src/pdf/entry'
import {publicChapter,publicEntry,publicText,publicUrl,sessionMatches,validSlug} from '../src/lib/shareEntry'
import {portraitSource,characterUrl} from '../src/lib/shareCharacter'
import type {Entity} from '../src/db/schema'

const visible={status:'published',archivedAt:null,isSpoiler:false}
assert(publicEntry(visible))
for(const change of [{status:'draft'},{status:'review'},{archivedAt:new Date()},{isSpoiler:true}]){
  assert(!publicEntry({...visible,...change}))
}
assert.equal(publicUrl('characters','idris'),characterUrl('idris'))
assert.equal(publicUrl('sessions','1','exemplo'),'https://atrias.petersouza.dev/sessions/exemplo/1')
for(const value of ['../abc','a/b','x?link=x','', 'a'.repeat(161)])assert(!validSlug(value))
for(const value of ['https://localhost/foo.png','/images/places/../app.png','/images/maps/x.svg','/images/places/%2e%2e/a.jpg'])assert(!portraitSource(value))
assert(publicChapter({status:'published',chapterNumber:1},'1'))
for(const status of ['approved','draft',null])assert(!publicChapter({status,chapterNumber:1},'1'))
assert(!publicChapter({status:'published',chapterNumber:1},'01'))
const session={campaign:'campanha-norte',sessionNumber:2}
assert(sessionMatches(session,session.campaign,'campanha-norte-2'))
assert(!sessionMatches(session,'norte','campanha-norte-2'))
assert(!sessionMatches(session,session.campaign,'campanha-norte-3'))
const refs=new Set(['/characters/idris'])
assert.equal(publicText('O[herói](/characters/idris) e [privado](/places/oculto)',refs),'O herói e […]')
const entity={name:'Amostra',slug:'exemplo',description:'Descrição',data:{
  residents:[{characterSlug:'idris',name:'Idris'},{characterSlug:'oculto',name:'privado'}],
  sections:[{title:'A',content:'privado',isSpoiler:true},{title:'B',content:'privado',visibility:'private'},
    {title:'C',content:'Narrativa'}],
  maps:[{type:'image',src:'/world-map.jpg',focus:{x:0,y:0,width:0.5,height:0.5}}],
  media:[{type:'image',src:'/images/places/privado.png',isPrivate:true}],
  properties:['Propriedade'],effects:['Efeito'],attunement:true,
}} as unknown as Entity
for(const kind of ['places','deities','factions','lore','monsters','items','others'] as const){
  const sheet=entrySheet(entity,kind,refs)
  assert(!JSON.stringify(sheet).includes('privado'))
  assert(sheet.sections.some(s=>s.content==='Narrativa'))
  if(kind==='places'){
    assert.deepEqual(sheet.crop,{x:0,y:0,w:4096,h:3921})
    assert(sheet.sections.some(s=>s.content==='Idris'))
  }
  if(kind==='items')assert(sheet.sections.some(s=>s.content.includes('Sintonização')&&s.content.includes('Efeito')))
}
console.log('Exportação de verbetes, referências, mapas e vínculos de sessões OK')