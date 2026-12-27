export type PlaceRef = {slug:string; name:string; kind?: string | null}
export type Stamp = {name:string; motif:'castle'|'forest'|'water'|'mountain'|'village'|'compass'|'crown'; artwork?:string}
export const general:Stamp = {name:'Átrias',motif:'compass'}

// A location's artwork is registered only once. Resolve visibility before selecting it.
const art = new Map([['abrigo-de-solaria','/solaria-carimbo.svg']])
export const residentChoices = new Map([['idris-rucandel','abrigo-de-solaria']])
const kinds = new Map<string, Stamp['motif']>()
for (const [motif, labels] of Object.entries({
  mountain:'montanha|montanhas|serra|cordilheira|pico|picos|colina|colinas|monte|montes|abismo|vale|desfiladeiro|ravina',
  forest:'floresta|bosque|mata|selva|florestas',
  water:'rio|lago|lagoa|baia|mar|costa|oceano|ilha|arquipelago|cachoeira|corredeiras|porto|vila pesqueira|vila portuaria|cidade portuaria',
  castle:'castelo|fortaleza|forte|cidade|capital|vila fortificada|burgo|torre|cidade fortificada',
  village:'vila|aldeia|povoado|vilarejo|entreposto|assentamento|povoacao',
  crown:'reino|imperio|principado|ducado',
})) for(const label of labels.split('|')) kinds.set(label,motif as Stamp['motif'])

export function placeStamp(place?:PlaceRef):Stamp {
  if(!place?.slug || !place.name?.trim()) return general
  const artwork=art.get(place.slug)
  if(artwork)return {name:place.name,motif:'castle',artwork}
  const type=typeof place.kind==='string'?place.kind.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase():''
  const motif=kinds.get(type)
  return motif?{name:place.name,motif}:general
}
export function residentStamp(slug:string,visible:PlaceRef[]){
  const choice=residentChoices.get(slug)
  return placeStamp(choice?visible.find(p=>p.slug===choice):visible.length===1?visible[0]:undefined)
}
export function singleReference(data:unknown){
  const ids=(data as {mapReferences?:unknown})?.mapReferences
  if(!Array.isArray(ids)||!ids.length||!ids.every(id=>typeof id==='string'&&id.trim()&&id===ids[0]))return
  return ids[0] as string
}