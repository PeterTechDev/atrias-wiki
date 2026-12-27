'use client'

import { useEffect, type ReactNode, useRef, useState } from 'react'
import { ExternalLink, ArrowLeft, ArrowRight, Expand, ImageOff, Play, X } from 'lucide-react'
import { isImageFocus, type CharacterMedia } from '@/lib/characterMedia'

import { controlBelowArt, rendition } from '@/lib/artwork'
import WikiImage from './WikiImage'
import {GalleryStamp} from './GalleryStamp'
import {general,type Stamp} from '@/lib/galleryStamp'
import s from './Gallery.module.css'

function MediaAsset({ item, name, expanded = false }: { item: CharacterMedia; name: string; expanded?: boolean }) {
  const [fallback,setFallback]=useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const src = item.type === 'video' && !expanded ? item.poster : item.src
  if (failed) return <span className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center text-stone-200" role="status">
    <ImageOff aria-hidden="true" className="h-8 w-8" />
    <span>Não foi possível carregar {item.type === 'video' ? 'o vídeo' : 'a imagem'}.</span>
    {expanded && <button type="button" className="min-h-11 rounded px-4 underline underline-offset-4" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Tentar novamente</button>}
  </span>
  if (item.type === 'video' && expanded) return <video key={attempt} src={item.src} controls playsInline preload="metadata" poster={item.poster || undefined} onError={() => setFailed(true)} className={s.video} aria-label={item.caption || `Vídeo de ${name}`}>
    {item.captions && <track kind="captions" src={item.captions} srcLang="pt-BR" label="Português" default />}
    Seu navegador não suporta este vídeo.
  </video>
  if (!src) return <span className="flex min-h-64 items-center justify-center"><Play aria-hidden="true" className="h-16 w-16 text-[#c6a862]" /></span>
  const focus = item.focus
  if(item.src==='/world-map.jpg'&&isImageFocus(focus,true)){
    const ratio=focus.width*8192/(focus.height*7842)
    return <svg role="img" aria-label={item.alt||name} style={{display:'block',width:'min(var(--w), calc(var(--h) * '+ratio+'))'}} viewBox={[focus.x*8192,focus.y*7842,focus.width*8192,focus.height*7842].join(' ')}><image href={item.src} width="8192" height="7842"/></svg>
  }
  if (item.type === 'image' && isImageFocus(focus)) {
    const height = 'var(--h)'
    return <span className="relative mx-auto block overflow-hidden" style={{
      aspectRatio: focus.aspect, width: `min(var(--w), calc(${height} * ${focus.aspect||1}))`,
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={attempt} src={src} alt={item.alt || item.caption || name} onError={() => setFailed(true)}
        className="absolute max-w-none" style={{
          width: `${100 / focus.width}%`, height: `${100 / focus.height}%`,
          left: `${-100 * focus.x / focus.width}%`, top: `${-100 * focus.y / focus.height}%`,
        }} />
    </span>
  }
  const responsive=!expanded && !fallback && item.type==='image' && rendition(src,640)!==src
  // Single candidates preserve natural dimensions even on high-density screens.
  return <picture key={attempt}>
    {responsive && <>
      <source media="(max-width: 600px) and (min-resolution: 1.5dppx)" srcSet={rendition(src,828)}/>
      <source media="(min-resolution: 1.5dppx)" srcSet={rendition(src,1200)}/>
    </>}
    <img src={responsive?rendition(src,640):src} alt={item.alt || item.caption || name}
      onError={() => responsive?setFallback(true):setFailed(true)} className={s.photo} fetchPriority={expanded ? 'auto' : 'high'} />
  </picture>
}

type Props={media:CharacterMedia[]; name:string; stamp?:Stamp; inscription?:string; portrait?:boolean; children?:ReactNode}

export default function ImageGallery({media,name,stamp=general,inscription=name,portrait=false,children}:Props) {
  const [index,setIndex]=useState(0)
  const [back,setBack]=useState(false)
  const [open,setOpen]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const start=useRef<[number,number]|null>(null)
  const count=media.length
  const current=media[index]??media[0]
  useEffect(()=>{
    if(!open)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{document.body.style.overflow=previous}
  },[open])
  if(!current)return null
  function move(by:number){
    if(count<2)return
    setBack(by<0)
    setIndex(i=>(i+by+count)%count)
    dialog.current?.scrollTo(0,0)
  }
  function show(){setOpen(true);dialog.current?.showModal()}
  const print=(item:CharacterMedia,expanded:boolean)=>(
    <span className={s.paper} data-portrait={portrait&&!item.focus&&item.type==='image'}>
      <span className={s.picture}><MediaAsset key={item.src} item={item} name={name} expanded={expanded}/></span>
      <span className={s.margin}>
        <span className={s.signature} data-long={inscription.length>20}>{inscription}</span>
        <span className={s.seal}><GalleryStamp stamp={stamp}/></span>
      </span>
    </span>
  )
  const desc=<>{current.caption}{current.credit&&<span className="block text-sm">Crédito: {current.credit}</span>}</>
  const action=current.type==='video'?'Ver vídeo':'Ampliar imagem'
  return <div className={s.gallery}>
    <button type="button" onClick={show} aria-label={action+' de '+name} className={children?s.atlas:s.preview}>
      {children||print(current,false)}
      {!children&&<span className={s.expand} data-below={controlBelowArt(current.src)}>{current.type==='video'?<Play size={16}/>:<Expand size={16}/>}{current.type==='video'?'Ver vídeo':'Ampliar'}</span>}
    </button>
    {!children&&(current.caption||current.credit)&&<p className={s.caption}>{desc}</p>}
    {count>1&&<div className={s.thumbs} aria-label="Selecionar mídia">
      {media.map((item,i)=><button key={i} type="button" aria-label={(item.type==='video'?'Vídeo ':'Imagem ')+(i+1)+(item.caption?': '+item.caption:'')} aria-pressed={index===i} onClick={()=>setIndex(i)}>
        {item.type==='video'?<Play size={20}/>:
          <WikiImage variant="icon" src={item.src} alt="" loading="lazy"/>}
      </button>)}
    </div>}
    <dialog className={s.viewer} ref={dialog} aria-label={'Galeria de '+name} onClose={()=>setOpen(false)}
      onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}
      onKeyDown={e=>{
        if(e.target instanceof HTMLVideoElement||count<2)return
        if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}
      }}>
      <button type="button" className={s.close} aria-label="Fechar galeria" onClick={()=>dialog.current?.close()}><X/></button>
      {open&&<div className={s.body}>
        <div className={s.stage} onTouchStart={e=>{
          const t=e.touches[0]
          start.current=e.touches.length===1&&!(e.target instanceof HTMLVideoElement)?[t.clientX,t.clientY]:null
        }} onTouchCancel={()=>{start.current=null}} onTouchEnd={e=>{
          const a=e.changedTouches[0],from=start.current
          start.current=null
          if(!from)return
          const dx=a.clientX-from[0]
          if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(a.clientY-from[1])*1.4)move(dx>0?-1:1)
        }}>
          {count>1&&current.type==='image'&&[-1,1].map(dir=>{
            const side=media[(index+dir+count)%count]
            return side.type==='image'&&<button key={dir} type="button" className={dir<0?s.left:s.right} aria-label={dir<0?'Ver imagem anterior':'Ver próxima imagem'} onClick={()=>move(dir)}>{print(side,false)}</button>
          })}
          <div className={s.sheet} key={index} data-back={back}>{print(current,true)}</div>
        </div>
        <div className={s.controls}>
          {count>1&&<button type="button" aria-label="Anterior" onClick={()=>move(-1)}><ArrowLeft/></button>}
          <span role="status" className={count===1?'sr-only':undefined}><span className="sr-only">{current.alt||current.caption||name}, </span>{index+1} / {count}</span>
          {count>1&&<button type="button" aria-label="Próxima" onClick={()=>move(1)}><ArrowRight/></button>}
        </div>
        {(current.caption||current.credit)&&<div className={s.description}>{desc}</div>}
        {current.type==='image'&&<div className={s.links}><a href={current.src} target="_blank" rel="noopener noreferrer">Abrir imagem original <ExternalLink size={14}/></a></div>}
      </div>}
    </dialog>
  </div>
}