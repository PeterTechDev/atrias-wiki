import { kinds, labels, reference, pageUrl, type Change, type Entry } from '@/lib/thaveus'
import styles from './page.module.css'

export function Records({
  rows,
  entries,
  change,
  chapter,
}: {
  rows: Change[]
  entries: Entry[]
  change: (rows: Change[]) => void
  chapter: boolean
}) {
  function patch(i: number, partial: Partial<Change>) {
    change(rows.map((r, j) => (j === i ? { ...r, ...partial } : r)))
  }
  return (
    <section>
      <h2>Fichas e referências</h2>
      <p>Escolha o que entra na wiki. Cada acréscimo vira um novo bloco com o título acima.</p>
      {rows.map((r, i) => {
        const e = entries.find((x) => x.id === r.id)
        return (
          <div key={i} className={styles.record}>
            <div className={styles.row}>
              <strong>
                {e ? (
                  <a target="_blank" rel="noreferrer" href={pageUrl(e.type, e.slug)}>
                    {r.name} ↗
                  </a>
                ) : (
                  r.name || 'Nova ficha'
                )}
              </strong>
              <small>{labels[r.type]}</small>
              <button type="button" onClick={() => change(rows.filter((_, j) => i !== j))}>
                Remover
              </button>
            </div>
            <details open={!r.name}>
              <summary>{r.id ? 'Escolher outra ficha' : 'Procurar ficha existente'}</summary>
              <label>
                Destino
                <select
                  value={r.id || ''}
                  onChange={(ev) => {
                    const hit = entries.find((x) => x.id === ev.target.value)
                    patch(
                      i,
                      hit
                        ? { ...reference(hit, r.note), action: chapter ? 'link' : 'append' }
                        : { id: null, revision: null, action: 'skip' },
                    )
                  }}
                >
                  <option value="">Nova página</option>
                  {entries.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {labels[x.type]}
                    </option>
                  ))}
                </select>
              </label>
            </details>
            {!r.id && (
              <div className={styles.pair}>
                <label>
                  Nome
                  <input
                    maxLength={160}
                    value={r.name}
                    onChange={(ev) => patch(i, { name: ev.target.value })}
                  />
                </label>
                <label>
                  Categoria
                  <select
                    value={r.type}
                    onChange={(ev) => patch(i, { type: ev.target.value as Change['type'] })}
                  >
                    {kinds.map((k) => (
                      <option key={k} value={k}>
                        {labels[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <label>
              Ação
              <select
                value={r.action}
                onChange={(ev) => patch(i, { action: ev.target.value as Change['action'] })}
              >
                <option value="skip">Não incluir</option>
                {r.id && chapter && <option value="link">Só citar na crônica</option>}
                {r.id ? (
                  <option value="append">Acrescentar à ficha</option>
                ) : (
                  <option value="create">Criar ficha pública</option>
                )}
              </select>
            </label>
            {['create', 'append'].includes(r.action) && (
              <label>
                Texto a publicar
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={r.note}
                  onChange={(ev) => patch(i, { note: ev.target.value })}
                />
              </label>
            )}
          </div>
        )
      })}
      <button
        type="button"
        disabled={rows.length >= 15}
        onClick={() =>
          change([...rows, { type: 'item', name: '', note: '', id: null, revision: null, action: 'skip' }])
        }
      >
        + Adicionar ficha ou referência
      </button>
    </section>
  )
}
