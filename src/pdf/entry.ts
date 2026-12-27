import type {Entity} from '@/db/schema'
import type {AdminCollection} from '@/app/admin/_lib/entityTypes'
import {getCharacterPortrait} from '@/lib/characterMedia'
import {atlasCrop,getPlaceContent,getPlaceMaps,type PlaceResident} from '@/lib/placeContent'
import {getPlaceMarker} from '@/lib/mapLocations'
import {itemSections} from '@/lib/itemSections'
import {getWikiSections} from '@/lib/wikiSections'
import {publicPart,publicUrl} from '@/lib/shareEntry'
import type {Sheet} from './character'

const headings={places:'Lugares',monsters:'Criaturas',items:'Itens',deities:'Divindades',
  lore:'Conhecimentos',factions:'Facções',others:'Outros'}

export function lines(value:unknown,separator='\n'):string{
  if(Array.isArray(value))return value.filter(v=>typeof v==='string').join(separator)
  return typeof value==='string'||typeof value==='number'?String(value):''
}

export function entrySheet(entity:Entity,collection:Exclude<AdminCollection,'characters'>,refs:Set<string>):Sheet{
  const d={...entity.data}
  for(const key of ['media','maps','sections']){
    if(Array.isArray(d[key]))d[key]=d[key].filter(publicPart)
  }
  const picture=getCharacterPortrait(d,entity.image)
  const sheet:Sheet={name:entity.name,heading:headings[collection],subtitle:'',url:publicUrl(collection,entity.slug),
    facts:[],sections:[],portrait:picture?.src,focus:picture?.focus}
  const fact=(label:string,key:string)=>sheet.facts.push([label,lines(d[key],', ')])
  const add=(title:string,value:unknown)=>sheet.sections.push({title,content:lines(value)})
  let sections=getWikiSections(d)
  if(collection!=='places')add('Descrição',entity.description)
  switch(collection){
    case 'places': {
      sheet.subtitle=[lines(d.type),lines(d.region)].filter(Boolean).join(' · ')
      fact('População','population')
      fact('Governo','government')
      fact('Clima','climate')
      const place=getPlaceContent(Array.isArray(d.sections)?{sections}:{},entity.description||'')
      add('Descrição',place.intro)
      add('Função',d.function)
      add('Arquitetura',d.design)
      sheet.sections.push(...place.sections)
      sections=[]
      add('Locais notáveis',d.notableLocations)
      if(Array.isArray(d.residents)){
        const residents:PlaceResident[]=d.residents.filter(publicPart)
        add('Residentes',residents.filter(r=>!r.characterSlug||refs.has('/characters/'+r.characterSlug))
          .map(r=>lines([r.name,r.role,r.description],' · ')))
      }
      const coords=getPlaceMarker(d,entity.slug)?.coords
      const atlas=getPlaceMaps(d).find(m=>m.src==='/world-map.jpg')
      sheet.crop=atlasCrop(atlas??{type:'image',src:'/world-map.jpg'},coords)
      break
    }
    case 'items':
      sheet.facts=[['Tipo',lines(d.type)||'Item'],['Raridade',lines(d.rarity)||'Comum']]
      sections=itemSections(d,sections)
      break
    case 'monsters':
      fact('Desafio','cr')
      fact('Tamanho','size')
      fact('Tipo','type')
      fact('Alinhamento','alignment')
      fact('Ambiente','environment')
      add('Habilidades',d.abilities)
      break
    case 'deities':
      fact('Alinhamento','alignment')
      fact('Domínios','domains')
      fact('Símbolo','symbol')
      break
    case 'factions':
      fact('Alinhamento','alignment')
      fact('Domínios','domains')
      fact('Portfólio','portfolio')
      fact('Sede','headquarters')
      fact('Liderança','leader')
      add('Objetivos',d.goals)
      break
    case 'lore':
      fact('Categoria','category')
      fact('Era','era')
      add('Significado',d.significance)
      add('Dogma',d.dogma)
      add('Provérbios',d.proverbs)
      break
  }
  sheet.sections.push(...sections)
  return sheet
}