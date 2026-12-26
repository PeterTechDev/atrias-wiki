import { useState, useEffect, useCallback } from 'react'
import { stages, type Usage, type Progress } from '@/lib/thaveusUsage'

type Run = { id: string; at: number; rows: Usage[] }
const dollars = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', minimumFractionDigits: 4 })
const cost = (rows: Usage[]) =>
  rows.some((r) => r.usd === null)
    ? 'preço indisponível'
    : dollars(rows.reduce((sum, r) => sum + (r.usd ?? 0), 0))

export function useLedger(userId: string) {
  const key = 'thaveus.vertex.usage.' + userId
  const [runs, setRuns] = useState<Run[]>([])
  const [temporary, setTemporary] = useState(false)
  const read = useCallback((): Run[] => {
    const saved = JSON.parse(localStorage.getItem(key) || '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter(
      (r) =>
        r?.at > Date.now() - 30 * 86400000 &&
        Array.isArray(r.rows) &&
        r.rows.length > 0 &&
        r.rows.every((u: Usage) => u && Object.hasOwn(stages, u.stage) && Number.isFinite(u.ms)),
    )
  }, [key])
  useEffect(() => {
    const refresh = () => {
      try {
        setRuns(read())
        setTemporary(false)
      } catch {
        setRuns([])
        setTemporary(true)
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === key) refresh()
    }
    const initial = window.requestAnimationFrame(refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.cancelAnimationFrame(initial)
      window.removeEventListener('storage', onStorage)
    }
  }, [key, read])
  const begin = (change: (s: string) => void) => {
    const run: Run = { id: crypto.randomUUID(), at: Date.now(), rows: [] }
    return (event: Progress) => {
      change(stages[event.stage] + '…')
      if (!event.usage) return
      run.rows.push(event.usage)
      const update = (prev: Run[]) =>
        [{ ...run, rows: [...run.rows] }, ...prev.filter((r) => r.id !== run.id)].slice(0, 200)
      try {
        const next = update(read())
        localStorage.setItem(key, JSON.stringify(next))
        setRuns(next)
      } catch {
        setTemporary(true)
        setRuns(update)
      }
    }
  }
  const last = runs[0]?.rows
  const panel = last ? (
    <details style={{ gridColumn: '1/-1', fontSize: '0.9rem', overflowWrap: 'anywhere' }}>
      <summary>Consumo dos rascunhos · último pedido {cost(last)}</summary>
      <small>Vertex AI · {last[0].model} · estimativa em dólares</small>
      {last.map((r, i) => (
        <small key={i} style={{ display: 'block', marginBlock: 6 }}>
          <b>{stages[r.stage].split(' · ')[0]}</b> · {(r.ms / 1000).toFixed(1)} s · {cost([r])}
          <br />
          {r.input} entrada · {r.output} saída · {r.thinking} raciocínio
        </small>
      ))}
      <small style={{ display: 'block' }}>
        Últimos 30 dias · {runs.length} {runs.length === 1 ? 'pedido' : 'pedidos'} · {cost(runs.flatMap((r) => r.rows))}
      </small>
      <small>
        Até 200 pedidos {temporary ? 'nesta aba' : 'neste navegador e endereço'}. Inclui tentativas com
        consumo informado. Exclui voz e conversa livre. O faturamento real pode variar.
      </small>
    </details>
  ) : null
  return { panel, begin }
}

export async function readProgress<T>(response: Response, notify: (event: Progress) => void): Promise<T> {
  if (!response.body) throw Error('Conexão interrompida. Seu texto foi preservado.')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    pending += value
    const lines = pending.split('\n')
    pending = lines.pop()!
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.result) {
        if (event.result.error) throw Error(event.result.error)
        return event.result
      }
      notify(event)
    }
  }
  throw Error('Conexão interrompida. Seu texto foi preservado.')
}
