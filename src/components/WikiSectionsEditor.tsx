'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUp, ArrowDown, Plus } from 'lucide-react'
import { moveWikiSection, type WikiSection } from '@/lib/wikiSections'
import { WikiTitleEditor } from './WikiTitleEditor'
import { WikiTextEditor } from './WikiTextEditor'
import { WikiSections } from './WikiSections'

const action = 'wiki-button wiki-button-quiet'
const field = 'mt-1 w-full rounded border border-stone-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-amber-800'

export function WikiSectionsEditor({ value, onChange, article = false }: { article?: boolean; value: WikiSection[]; onChange: (value: WikiSection[]) => void }) {
  const id = useId()
  const root = useRef<HTMLElement>(null)
  const pendingFocus = useRef<number | null>(null)
  const [preview, setPreview] = useState(false)
  const [status, setStatus] = useState('')
  const [removed, setRemoved] = useState<{ section: WikiSection; index: number } | null>(null)
  useLayoutEffect(() => {
    if (pendingFocus.current === null) return
    root.current?.querySelector<HTMLElement>(`[data-block-title="${pendingFocus.current}"]`)?.focus()
    pendingFocus.current = null
  }, [value, preview])
  function focus(index: number) {
    pendingFocus.current = index
  }
  function updateTitle(index: number, title: string) {
    onChange(value.map((item, i) => i === index ? { ...item, title } : item))
  }
  function move(index: number, step: number) {
    onChange(moveWikiSection(value, index, step))
    setStatus(`Seção ${index + 1} movida para a posição ${index + step + 1}.`)
    focus(index + step)
  }
  return <section ref={root} aria-labelledby={`${id}-heading`} className="border-t border-stone-300 pt-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-slate-800">Seções</h2>
      {!!value.length && <button type="button" className={action} aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Voltar à edição' : 'Prévia das seções'}</button>}
    </div>
    {value.length > 1 && <p className="mt-2 text-sm text-slate-600">Use as setas para reordenar as seções.</p>}
    <p role="status" className="sr-only">{status}</p>
    <div hidden={preview} onInvalidCapture={() => flushSync(() => setPreview(false))}>
      {value.map((section, index) => <fieldset key={index} className="mt-6 min-w-0 border-b border-stone-300 pb-6">
        <legend className="sr-only">Seção {index + 1}</legend>
        <label className="block text-sm text-slate-700">
          <span className="sr-only">Título da seção {index + 1}</span>
          {article ? <WikiTitleEditor sectionIndex={index} textId={`${id}-text-${index}`} value={section.title} onChange={title => updateTitle(index, title)} />
            : <input placeholder="Título da seção" data-block-title={index} required maxLength={120} value={section.title} className={field} onChange={event => updateTitle(index, event.target.value)} />}
        </label>
        <label htmlFor={`${id}-text-${index}`} className="sr-only">Texto da seção {index + 1}</label>
        <WikiTextEditor placeholder="Escreva o texto da seção…" id={`${id}-text-${index}`} required rows={6} maxLength={50000} value={section.content} className={field} onChange={content => onChange(value.map((item, i) => i === index ? { ...item, content } : item))} />
        <div className="section-actions mt-2 flex flex-wrap items-center gap-2">
          {value.length > 1 && <>
          <button type="button" className={action} disabled={!index} aria-label={`Mover seção ${index + 1} para cima`} onClick={() => move(index, -1)}><ArrowUp size={18} aria-hidden="true" /></button>
          <button type="button" className={action} disabled={index === value.length - 1} aria-label={`Mover seção ${index + 1} para baixo`} onClick={() => move(index, 1)}><ArrowDown size={18} aria-hidden="true" /></button>
          </>}
          <button type="button" className={`${action} wiki-button-danger`} onClick={() => { setRemoved({ section, index }); onChange(value.filter((_, i) => i !== index)); setStatus(`Seção ${index + 1} removida. Você pode desfazer.`) }}>Remover seção {index + 1}</button>
        </div>
      </fieldset>)}
    </div>
    {preview && <WikiSections sections={value} />}
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button type="button" className={action} disabled={value.length >= 30} onClick={() => { setPreview(false); onChange([...value, { title: '', content: '' }]); focus(value.length) }}><Plus size={18} aria-hidden="true" />Adicionar seção</button>
      <span className="text-sm text-slate-600">{value.length} de 30 seções</span>
      {removed && <button type="button" className={action} disabled={value.length >= 30} onClick={() => { const next = [...value]; next.splice(removed.index, 0, removed.section); onChange(next); setRemoved(null); setPreview(false); focus(Math.min(removed.index, value.length)) }}>Desfazer remoção</button>}
    </div>
  </section>
}
