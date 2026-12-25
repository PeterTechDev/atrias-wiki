'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { consult } from '@/lib/knowledgeSearch'

const labels = {
  improvaveis: 'Improváveis de Solária', guilda: 'Missões da Guilda', mundo: 'Mundo de Átrias',
  furias: 'Fúrias de Videnserg', sanguine: 'Sanguine Errant', justicares: 'Justiçares',
  paragon: 'Paragon', glitterdoom: 'Glitterdoom', hecatombe: 'Hecatombe', infamia: 'Infâmia',
  'tumba-dos-valentes': 'Tumba dos Valentes', 'nova-atrias': 'Nova Átrias',
  historico: 'Textos desatualizados', escudo: 'Escudo do mestre', referencias: 'Referências de RPG',
}
export function ThaveusArchive({expanded=false}:{expanded?:boolean}={}) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [answer,setAnswer] = useState<Awaited<ReturnType<typeof consult>>>()
  return <details open={expanded || undefined} style={{marginBlock:'1rem',overflowWrap:'anywhere'}}>
    <summary style={{cursor:'pointer'}}>Consultar o acervo do mestre</summary>
    <p>Consulta do mestre. Com o Jev ativo, a TypeSafe recebe a pergunta e até oito trechos por coleção para ordenar as fontes.</p>
    <form style={{display:'grid',gap:'0.75rem',gridTemplateColumns:'minmax(0,1fr)'}}
      onChange={() => {setAnswer(undefined);setError('')}}
      onSubmit={async event => {
        event.preventDefault()
        const body = Object.fromEntries(new FormData(event.currentTarget))
        setBusy(true)
        setAnswer(undefined)
        setError('')
        try {
          const token = (await supabase.auth.getSession()).data.session?.access_token
          if (!token) throw Error('Entre com a conta do mestre.')
          const res = await fetch('/api/wiki/thaveus/archive', {
            method:'POST', headers:{ Authorization:'Bearer '+token, 'Content-Type':'application/json' },
            body:JSON.stringify(body),
          })
          const data = await res.json()
          if (!res.ok) throw Error(data.error)
          setAnswer(data)
        } catch (e) { setError(e instanceof Error ? e.message : 'Falha na consulta.') }
        finally {setBusy(false)}
      }}>
      <select aria-label="Campanha ou coleção" name="campaign" disabled={busy}>
        {Object.entries(labels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <label style={{display:'flex',alignItems:'center',gap:'0.5rem'}}>
        <input type="checkbox" name="includeWorld" disabled={busy} />
        Incluir também Mundo de Átrias
      </label>
      <textarea aria-label="Pergunta ao acervo" name="question" required disabled={busy} minLength={3} maxLength={500}
        placeholder="O que os relatos dizem sobre o Mosteiro do Coro Silente?" />
      <button type="submit" disabled={busy}>{busy ? 'Consultando…':'Perguntar ao acervo'}</button>
    </form>
    <div aria-live="polite">
      {error && <p>{error}</p>}
      {answer && <>
        <small>{answer.mode === 'jev' ? 'Fontes ordenadas pelo Jev' : answer.mode === 'fallback' ? 'Jev indisponível em parte ou em toda a busca · ordem local onde necessário' : 'Busca local'}</small>
        <p>{answer.reply}</p>
        {answer.sources.map((s,i) => {
          const start = s.focus ? s.excerpt.indexOf(s.focus) : -1
          return <div key={i}>
            <p style={{whiteSpace:'pre-line'}}>“{start < 0 ? s.excerpt : <>
              {s.excerpt.slice(0,start)}<strong>{s.focus}</strong>{s.excerpt.slice(start+s.focus.length)}
            </>}”</p>
            <small>{i+1}. {s.campaign && labels[s.campaign as keyof typeof labels]} · {s.document} · trecho {s.chunk}{s.ocr && ' · OCR, conferir original'}</small>
          </div>
        })}
        {answer.links.length>0 && <p>Vínculos a conferir · {answer.links.map(e => e.name).join(', ')}</p>}
        {answer.review.map(note => <p key={note}>{note}</p>)}
      </>}
    </div>
  </details>
}
