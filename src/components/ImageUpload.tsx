'use client'

import { useState } from 'react'
import {imageGrade,imageNote} from '@/lib/artwork'
import { uploadMedia } from '@/lib/memberClient'

export function ImageUpload({ onUpload, onBusyChange, artwork=false }: { artwork?: boolean; onUpload: (url: string) => void; onBusyChange: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div>
    <label className="block text-sm font-medium text-slate-800">Enviar foto
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="mt-2 block min-h-11 w-full text-sm file:mr-3 file:rounded file:border-0 file:bg-amber-100 file:px-4 file:py-3 file:text-amber-950 focus-visible:outline-2 focus-visible:outline-amber-800" onChange={async event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setError('')
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024 || !file.size) {
          setError('Escolha uma imagem JPG, PNG ou WebP de até 5 MB.'); return
        }
        setBusy(true); onBusyChange(true)
        try {
          const bitmap=await createImageBitmap(file).catch(()=>null)
          if(!bitmap)throw Error('Não foi possível ler a imagem. Escolha um arquivo JPG, PNG ou WebP válido.')
          const {width,height}=bitmap
          bitmap.close()
          if(artwork && imageGrade(width,height)==='icon')throw Error(imageNote(width,height))
          onUpload(await uploadMedia(file, 'wiki-media'))
        } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível enviar a foto.') }
        finally { setBusy(false); onBusyChange(false) }
      }} />
    </label>
    <p className="mt-1 text-xs text-slate-600">JPG, PNG ou WebP, até 5 MB. As fotos enviadas são públicas.</p>
    {busy && <p role="status" className="mt-2 text-sm text-amber-900">Enviando foto…</p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
  </div>
}
