import {useId} from 'react'
import Image from 'next/image'
import {Castle, Trees, Waves, MountainSnow, House, Compass, Crown} from 'lucide-react'
import type {Stamp} from '@/lib/galleryStamp'
const icons={castle:Castle,forest:Trees,water:Waves,mountain:MountainSnow,village:House,compass:Compass,crown:Crown}

export function GalleryStamp({stamp}:{stamp:Stamp}){
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const label='Carimbo de '+stamp.name
  if(stamp.artwork)return <Image src={stamp.artwork} width={180} height={180} alt={label} unoptimized/>
  const Symbol=icons[stamp.motif]
  const words=stamp.name.toLocaleUpperCase('pt-BR').split(/\s+/)
  let top='WIKI',bottom=words.join(' ')
  if(words.length>1){
    const options=words.slice(1).map((_,i)=>[words.slice(0,i+1).join(' '),words.slice(i+1).join(' ')])
    ;[top,bottom]=options.sort((a,b)=>Math.max(...a.map(t=>t.length))-Math.max(...b.map(t=>t.length)))[0]
  }
  return <svg viewBox="0 0 180 180" role="img" aria-label={label} color="#862f1d" fill="currentColor">
    <defs>
      <path id={id+'a'} d="M24 90 A66 66 0 0 1 156 90"/>
      <path id={id+'b'} d="M12 90 A78 78 0 0 0 168 90"/>
    </defs>
    <g fill="none" stroke="currentColor">
      <circle cx="90" cy="90" r="85" strokeWidth="4"/>
      <circle cx="90" cy="90" r="80" strokeWidth="1.6"/>
      <circle cx="90" cy="90" r="58" strokeWidth="3"/>
      <circle cx="90" cy="90" r="53" strokeWidth="2" strokeDasharray="1 3"/>
    </g>
    <path d="M20 81l3 6 6 3-6 3-3 6-3-6-6-3 6-3zM160 81l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/>
    <g transform="translate(54 54)"><Symbol size={72} strokeWidth={1.65}/></g>
    {[top,bottom].map((text,i)=><text key={i} textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize={Math.min(21,215/text.length)} letterSpacing={text.length>10?1:2}>
      <textPath href={'#'+id+(i?'b':'a')} startOffset="50%">{text}</textPath>
    </text>)}
  </svg>
}