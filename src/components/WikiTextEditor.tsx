'use client'

import { useEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { Eye, Link2, X } from 'lucide-react'
import { entityTypeToCollection } from '@/app/admin/_lib/entityTypes'
import type { SearchResult } from '@/types/entities'
import { insertWikiLink } from '@/lib/wikiLinks'
import { WikiText } from './WikiText'

export function WikiTextEditor({ value, onChange, ...props }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & { value: string; onChange: (value: string) => void }) {
  const scope = props.id === 'entity-description' ? 'da introdução' : 'desta seção'
  const textarea = useRef<HTMLTextAreaElement>(null)
  const selection = useRef({ start: 0, end: 0 })
  const [selected, setSelected] = useState(false)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    if (!open || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        if (!response.ok) throw new Error()
        const pages: SearchResult[] = await response.json()
        if (controller.signal.aborted) return
        const matches = pages.filter(page => page.type !== 'session')
        setResults(matches)
        setStatus(matches.length ? '' : 'Nenhuma página encontrada. Tente outro nome.')
      } catch {
        if (!controller.signal.aborted) setStatus('Não foi possível buscar. Altere a busca para tentar novamente.')
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [open, query])

  function search(text: string) {
    setQuery(text)
    setResults([])
    setStatus(text.trim().length < 2 ? 'Digite pelo menos 2 caracteres.' : 'Buscando páginas…')
  }

  function close() {
    setOpen(false)
    textarea.current?.focus()
    textarea.current?.setSelectionRange(selection.current.start, selection.current.end)
  }

  function insert(page: SearchResult) {
    const { start, end } = selection.current
    const next = insertWikiLink(value, start, end, page.name, `/${entityTypeToCollection[page.type]}/${page.slug}`)
    if (props.maxLength && next.value.length > props.maxLength) {
      setStatus('A referência ultrapassa o limite de texto deste campo.')
      return
    }
    setSelected(false)
    onChange(next.value)
    setOpen(false)
    requestAnimationFrame(() => {
      textarea.current?.focus()
      textarea.current?.setSelectionRange(next.cursor, next.cursor)
    })
  }

  return <div className="wiki-prose-editor" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setSelected(false)
  }}>
    <textarea {...props} ref={textarea} value={value}
      onSelect={event => {
        props.onSelect?.(event)
        const { selectionStart, selectionEnd } = event.currentTarget
        setSelected(selectionStart !== selectionEnd)
      }} onChange={event => { setSelected(false); setOpen(false); onChange(event.target.value) }} />
    <div data-selection={selected || open} className="wiki-tools mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-700">
      <button type="button" disabled={props.disabled} aria-expanded={open} className="wiki-button wiki-button-quiet" onClick={() => {
        if (open) return close()
        selection.current = { start: textarea.current?.selectionStart ?? value.length, end: textarea.current?.selectionEnd ?? value.length }
        search(value.slice(selection.current.start, selection.current.end))
        setOpen(true)
      }}>
        {open ? <X size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
        {open ? 'Fechar busca' : selected ? 'Vincular seleção' : 'Inserir referência'}
      </button>
      <button type="button" aria-expanded={preview} className="wiki-button wiki-button-quiet" onClick={() => setPreview(!preview)}>
        <Eye size={16} aria-hidden />
        <span>{preview ? 'Ocultar prévia' : <>Prévia<span className="max-sm:sr-only"> {scope}</span></>}</span>
      </button>
    </div>
    {open && <div className="wiki-lookup mt-2 rounded border border-stone-300 bg-white p-3 text-slate-900" onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); close() } }}>
      <label className="block text-sm">Buscar página na wiki
        <input autoFocus value={query} onChange={event => search(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} className="mt-1 min-h-11 w-full rounded border border-slate-300 px-3" />
      </label>
      <p role="status" className="mt-2 text-sm">{status}</p>
      <ul className="max-h-60 overflow-y-auto">{results.map(page => <li key={page.id}><button type="button" className="min-h-11 w-full rounded px-2 py-2 text-left hover:bg-amber-50 focus-visible:outline-2" onClick={() => insert(page)}>{page.name}<span className="ml-2 break-all text-xs text-slate-500">/{entityTypeToCollection[page.type]}/{page.slug}</span></button></li>)}</ul>
      <button type="button" className="wiki-button wiki-button-quiet mt-2" onClick={close}>Cancelar</button>
    </div>}
    {preview && <div className="wiki-inline-preview mt-3 whitespace-pre-wrap break-words rounded border border-stone-300 bg-white p-4 text-slate-800">{value.trim() ? <WikiText text={value} /> : <em>Escreva um trecho para visualizar a prévia.</em>}</div>}
  </div>
}
