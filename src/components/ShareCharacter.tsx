'use client'
import {useRef,useState} from 'react'
import {Copy,FileDown,Share2,X} from 'lucide-react'
import {publicUrl} from '@/lib/shareEntry'
import s from './ShareCharacter.module.css'

export default function ShareCharacter({slug,name,collection="characters",campaign}:{slug:string;name:string;collection?:string;campaign?:string}){
  const dialog=useRef<HTMLDialogElement>(null)
  const field=useRef<HTMLTextAreaElement>(null)
  const [message,setMessage]=useState('')
  const [native,setNative]=useState(false)
  const [busy,setBusy]=useState(false)
  const url=publicUrl(collection,slug,campaign)
  const path=new URL(url).pathname
  const label=collection==='characters'?'ficha':collection==='sessions'?'sessão':'página'
  async function copy(){
    try{await navigator.clipboard.writeText(url);setMessage('Link copiado.')}
    catch{field.current?.focus();field.current?.select();setMessage('Link selecionado. Use a opção Copiar do dispositivo.')}
  }
  async function share(){
    try{await navigator.share({title:name+' · Wiki Átrias',url})}
    catch(err){if((err as Error).name!=='AbortError'){setNative(false);setMessage('Use Copiar link para compartilhar esta página.')}}
  }
  async function download(){
    setBusy(true);setMessage('Preparando o PDF…')
    try{
      const r=await fetch('/api/export'+path,{cache:'no-store'})
      if(!r.ok||!r.headers.get('content-type')?.includes('application/pdf'))throw Error()
      const link=document.createElement('a')
      link.href=URL.createObjectURL(await r.blob())
      link.download=(campaign?campaign+'-':'')+slug+'.pdf'
      document.body.append(link);link.click();link.remove()
      setTimeout(()=>URL.revokeObjectURL(link.href),60000)
      setMessage('Download iniciado.')
    }catch{setMessage('Não foi possível gerar o PDF. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <>
    <button className={s.trigger} type="button" aria-haspopup="dialog" onClick={()=>{
      setNative(typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare({url})))
      setMessage('');dialog.current?.showModal()
    }}><Share2 size={17}/>Compartilhar e exportar</button>
    <dialog ref={dialog} className={s.panel} aria-label="Compartilhar e exportar" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <section>
        <button aria-label="Fechar opções" className={s.close} type="button" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <h2>{name}</h2>
        <label>Link público da {label}<textarea rows={2} ref={field} value={url} readOnly onFocus={e=>e.target.select()}/></label>
        <button type="button" onClick={copy}><Copy size={17}/>Copiar link</button>
        {native&&<button type="button" onClick={share}><Share2 size={17}/>Compartilhar pelo dispositivo</button>}
        <button type="button" disabled={busy} className={s.download} onClick={download}><FileDown size={18}/>Baixar PDF</button>
        <div role="status">{message}</div>
      </section>
    </dialog>
  </>
}