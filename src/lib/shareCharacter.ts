export function characterUrl(slug:string) {
  return 'https://atrias.petersouza.dev/characters/'+encodeURIComponent(slug)
}

export function canShareCharacter(entity: {
  type:string; status:string|null; isSpoiler:boolean|null; archivedAt:Date|null
}) {
  return entity.type==='character' && entity.status==='published' &&
    entity.isSpoiler!==true && entity.archivedAt===null
}

// Accept only local Wiki art and public objects in this Wiki's bucket.
export function portraitSource(value:string,endpoint?:string) {
  if (/^\/images\/(?:characters|places|monsters|maps|campaigns)\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N} _'’().-]+\.(?:png|jpe?g|webp)$/iu.test(value))
    return {file:value}
  if(!endpoint || !/^https:\/\/[^/?#@\\]+\/wiki-media\/[\w-]+\/[\w-]+\.(png|jpe?g|webp)$/i.test(value))return
  try {
    const url=new URL(value)
    if(url.origin===new URL(endpoint).origin && url.hostname.endsWith('.neon.tech') && !url.port)
      return {url:url.href}
  } catch { return }
}