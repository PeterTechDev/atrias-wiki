import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Client } from 'pg'


export const model = 'multilingual-e5-small-761b726-v1'
export function localClient() {
  const url = process.env.ATRIAS_INDEX_DATABASE_URL
  if (!url || new URL(url).host!=='127.0.0.1:55432' || new URL(url).search || new URL(url).pathname!=='/atrias_wiki') throw Error('ATRIAS_INDEX_DATABASE_URL ausente')
  const db = new Client({ connectionString: url })
  if (!['localhost', '127.0.0.1', '::1'].includes(db.host)) throw Error('Banco não local')
  return db
}

export function encoder() {
  const proc = spawn('python', ['-X','utf8','scripts/acervo/e5/e5.py'], { stdio: ['pipe','pipe','inherit'] })
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
  return {
    async encode(text: string, kind: 'passage' | 'query') {
      proc.stdin.write(JSON.stringify({ text, kind }) + '\n')
      const response = await lines.next()
      if (response.done) throw Error('Falha ao calcular embedding local')
      const vector = JSON.parse(response.value)
      if (vector.length !== 384 || !vector.every(Number.isFinite)) throw Error('Vetor inválido')
      return JSON.stringify([...vector, ...Array(1152).fill(0)])
    },
    close() { proc.stdin.end() },
  }
}
