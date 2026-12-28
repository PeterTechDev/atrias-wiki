import type { Client } from 'pg'
import { readFile } from 'node:fs/promises'
import { version, hash, splitText } from './documents'

type RecordInfo = {
  fileHash: string
  campaign: string
  kind: 'catalog' | 'text' | 'ocr'
  origins: { origin: string, category: string, modified: string }[]
  textFile?: string
}
export type Manifest = Record<string, RecordInfo>


// Caller owns the transaction. Keep the previous snapshot on any extraction or SQL error.
export async function indexInbox(db: Client, root: string, manifest: Manifest) {
  const owner = 'atrias-acervo'
  const prefix = owner + '/'
  const files = Object.keys(manifest).sort()
  if (!files.length) throw Error('Nenhum documento encontrado. Índice preservado.')
  await db.query("SELECT pg_advisory_xact_lock(hashtext('atrias-inbox'))")
  const previous = await db.query(`
    SELECT source, min(metadata->>'revisionHash') AS digest,
      bool_and(coalesce(metadata->>'version' = $2, false)) AND
      count(*) = min((metadata->>'count')::int) AS complete
    FROM knowledge_chunks WHERE metadata->>'owner'=$1 GROUP BY source
  `, [owner, String(version)])
  const pending = new Map(previous.rows.map(row => [row.source, row]))
  const stats = { indexed: 0, skipped: 0, removed: 0, missing: 0, chunksWritten: 0 }
  for (const path of files) {
    const source = prefix + path
    const old = pending.get(source)
    pending.delete(source)
    try {
      const record = manifest[path]
      const doc = record
      const revisionHash = hash(JSON.stringify(record))
      if (old?.complete && old.digest === revisionHash) {
        stats.skipped++
        continue
      }
      const chunks = splitText(doc.textFile
        ? await readFile(root + '/' + doc.textFile, 'utf8')
        : path.split('/').pop()!)
      if (!chunks.length) throw Error('Documento vazio')
      await db.query("DELETE FROM knowledge_chunks WHERE source=$1 AND metadata->>'owner'=$2", [source, owner])
      const rows = chunks.map(({ content, ...location }, index) => ({
        content,
        metadata: {
          ...record, owner, version, path, revisionHash, fileHash: doc.fileHash, index, count: chunks.length,
          ...location, visibility: 'dm', enrichments: {},
        },
      }))
      await db.query(`
        INSERT INTO knowledge_chunks (source, title, content, metadata)
        SELECT $1, $2, content, metadata FROM jsonb_to_recordset($3::jsonb)
          AS parts(content text, metadata jsonb)
      `, [source, path.split('/').pop(), JSON.stringify(rows)])
      stats.indexed++
      stats.chunksWritten += rows.length
    } catch (cause) {
      throw new Error('Falha ao indexar ' + path, { cause })
    }
  }
  stats.missing = pending.size
  return stats
}
