import {portraitSource} from './shareCharacter'
import type {CharacterMedia} from './characterMedia'

// Only these legacy icons have a verified, higher-resolution counterpart.
const portraits = new Map<string,string>([
  'abigail', 'bertrand', 'marcellus-stone', 'lysandra', 'gwendolyn-de-roccia',
  'isadora', 'barao-aric-valtor', 'thorne-ravenwood',
].map(slug => [`/images/characters/solaria/${slug}.png`, `/images/characters/${slug}.png`] as const))
const originals = new Set<string>([
  ...portraits.values(),
  '/images/characters/lysandra-inteira.png',
  '/images/characters/gwendolyn-de-roccia-inteira.png',
  '/images/characters/isadora-inteira.png',
])

export const controlBelowArt=(src:string)=>originals.has(src)

export function fullArtwork(item:CharacterMedia):CharacterMedia{
  if(item.type!=='image'||item.focus)return item
  const src=portraits.get(item.src)
  return src ? {...item,src} : item
}

export function imageGrade(width:number,height:number){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)throw Error('Imagem inválida.')
  const short=Math.min(width,height),long=Math.max(width,height)
  return short<320||long<480?'icon':short<800||long<1200?'standard':'large'
}

export function imageNote(width:number,height:number){
  const grade=imageGrade(width,height)
  const size=width+' × '+height+' px. '
  if(grade==='icon')return size+'Use apenas como miniatura ou ícone. Para a ficha, escolha uma imagem com pelo menos 320 px no lado menor e 480 px no maior. Você pode remover a mídia e salvar sem imagem.'
  return size+(grade==='large'?'Boa resolução para a ficha e a ampliação.':'Adequada para a ficha. Para ampliar com mais nitidez, prefira 800 × 1200 px ou mais, em qualquer orientação.')
}

// Next serves only smaller versions. The source stored in the entry never changes.
export function rendition(src:string,width:128|256|640|828|1200,endpoint=process.env.NEXT_PUBLIC_WIKI_MEDIA_URL){
  if(!portraitSource(src,endpoint)||src.startsWith('/images/characters/solaria/'))return src
  return '/_next/image?url='+encodeURIComponent(src)+'&w='+width+'&q=75'
}

export function isDerivative(src:string){
  try{return new URL(src,'https://atrias.petersouza.dev').pathname==='/_next/image'}catch{return false}
}

export async function measureImage(src:string){
  const image=new Image()
  image.referrerPolicy='no-referrer'
  let timer:ReturnType<typeof setTimeout>|undefined
  image.src=src
  try{
    await Promise.race([image.decode(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error()),15000)})])
  }catch{throw Error('Não foi possível ler a imagem. Verifique o arquivo ou remova a mídia para salvar sem imagem.')}finally{clearTimeout(timer)}
  return {width:image.naturalWidth,height:image.naturalHeight}
}

export async function checkNewArt(items:CharacterMedia[],existing:CharacterMedia[]){
  const old=new Set(existing.filter(item=>item.type==='image').map(item=>item.src))
  for(const item of items){
    if(item.type!=='image'||old.has(item.src))continue
    if(isDerivative(item.src))throw Error('Use o endereço da imagem original, sem redimensionamento.')
    const {width,height}=await measureImage(item.src)
    if(imageGrade(width,height)==='icon')throw Error(imageNote(width,height))
    old.add(item.src)
  }
}