import {getMapEntries} from '@/db/queries/entities'
import {getPlaceMarker} from '@/lib/mapLocations'
import {singleReference,placeStamp,general} from '@/lib/galleryStamp'
import type {CharacterMedia} from '@/lib/characterMedia'
import ImageGallery from './ImageGallery'

export default async function LinkedGallery({media,name,data}:{media:CharacterMedia[];name:string;data:unknown}){
  if(!media.length)return null
  const ref=singleReference(data)
  let stamp=general
  if(ref){
    const places=(await getMapEntries()).filter(p=>p.type==='place'&&p.status==='published'&&getPlaceMarker({mapMarker:p.hasMarker?p.marker:undefined},p.slug)?.id===ref)
    if(places.length===1)stamp=placeStamp(places[0])
  }
  return <ImageGallery media={media} name={name} stamp={stamp}/>
}