import { localClient, encoder, model } from './local-e5'

async function main() {
  const db = localClient()
  await db.connect()
  const worker = encoder()
  try {
    await db.query(`CREATE INDEX IF NOT EXISTS knowledge_acervo_fts ON knowledge_chunks
      USING gin(to_tsvector('portuguese', content)) WHERE metadata->>'owner'='atrias-acervo'`)
    await db.query(`CREATE INDEX IF NOT EXISTS knowledge_acervo_campaign ON knowledge_chunks
      ((metadata->>'campaign')) WHERE metadata->>'owner'='atrias-acervo'`)
    const { rows } = await db.query(`SELECT id,content,title,metadata FROM knowledge_chunks
      WHERE metadata->>'owner'='atrias-acervo' AND metadata->>'kind' IN ('text','ocr')
      AND (embedding IS NULL OR metadata->>'embeddingModel' IS DISTINCT FROM $1)
      ORDER BY metadata->>'campaign'='referencias', source`, [model])
    console.log('Pendentes:', rows.length)
    let count = 0
    for (const row of rows) {
      const vector = await worker.encode(row.title + '\n' + row.content, 'passage')
      await db.query(`UPDATE knowledge_chunks SET embedding=$1,
        metadata=jsonb_set(metadata,'{embeddingModel}',to_jsonb($2::text))
        WHERE id=$3 AND metadata->>'chunkHash'=$4`, [vector, model, row.id, row.metadata.chunkHash])
      if (++count % 100 === 0) console.log(count)
    }
    console.log('Concluídos:', count)
  } finally {
    worker.close()
    await db.end()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
