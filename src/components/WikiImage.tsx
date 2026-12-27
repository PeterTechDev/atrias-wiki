'use client'

import { rendition } from '@/lib/artwork'
import { useState, type ImgHTMLAttributes } from 'react'
import { ImageOff } from 'lucide-react'

export default function WikiImage({variant,...props}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string; variant?: 'icon'|'list' }) {
  const [retry,setRetry]=useState('')
  const pair=variant==='icon'?[128,256] as const:[256,640] as const
  const reduced=variant && retry!==props.src && rendition(props.src,pair[0])!==props.src
  const sources=reduced?{src:rendition(props.src,pair[0]),srcSet:rendition(props.src,pair[0])+' 1x, '+rendition(props.src,pair[1])+' 2x'}:{}
  const [failedSrc, setFailedSrc] = useState<string>()
  if (failedSrc === props.src) return <span className={props.className} role="img" aria-label="Imagem indisponível" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <ImageOff aria-hidden="true" size={28} />
  </span>
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} {...sources} alt={props.alt ?? ''} onError={() => reduced?setRetry(props.src):setFailedSrc(props.src)} />
}
