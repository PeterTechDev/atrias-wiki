import {parseWikiLinks} from './wikiLinks'

export const validSlug = (slug:string) => /^[a-z0-9-]{1,160}$/.test(slug)

export function publicUrl(collection:string,slug:string,campaign?:string) {
  return 'https://atrias.petersouza.dev/'+[collection,...(campaign?[campaign]:[]),slug].map(encodeURIComponent).join('/')
}

export function publicEntry(entity:{status:string|null;isSpoiler:boolean|null;archivedAt:Date|null}) {
  return entity.status==='published' && entity.isSpoiler!==true && entity.archivedAt===null
}

export function publicChapter(log:{status:string|null;chapterNumber:number},chapter:string) {
  return log.status==='published' && String(log.chapterNumber)===chapter && /^\d{1,9}$/.test(chapter)
}

export function sessionMatches(data:Record<string,unknown>,campaign:string,chapter:string) {
  const n=data.sessionNumber
  const key=campaign.replace(/-+/g,'-').slice(0,50).replace(/^campanha-/,'')
  return validSlug(campaign) && data.campaign===campaign && typeof n==='number' && Number.isInteger(n) &&
    n>=1 && n<=999 && chapter==='campanha-'+key+'-'+n
}

export function publicPart(value:unknown) {
  if(!value || typeof value!=='object')return false
  const v=value as Record<string,unknown>
  return !v.isSpoiler && !v.spoiler && !v.private && !v.isPrivate && !v.archivedAt && !v.archived && !v.hidden && v.visible!==false && v.public!==false &&
    (!v.visibility || v.visibility==='public') && (!v.status || v.status==='published')
}

export function publicText(value:string,allowed:Set<string>) {
  return parseWikiLinks(value).reduce((result,part)=>{
    const text=part.href && !allowed.has(part.href)?'[…]':part.text
    return result+(/[\p{L}\p{N}]$/u.test(result)&&/^[\p{L}\p{N}]/u.test(text)?' ':'')+text
  },'').replace(/\[[^\]\n]+\]\(\/[^)\n]*\)/g,'[…]')
}