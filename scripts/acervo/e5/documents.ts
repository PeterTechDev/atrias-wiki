import { createHash } from 'node:crypto'

export const version = 1
export function hash(input: Buffer | string) {
  return createHash('sha256').update(input).digest('hex')
}

export function splitText(text: string) {
  const chunks = []
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + 4000, text.length)
    if (end < text.length) {
      const boundary = Math.max(text.lastIndexOf('\n', end - 1), text.lastIndexOf(' ', end - 1))
      if (boundary >= start + 3000) end = boundary + 1
      else if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    }
    const content = text.slice(start, end)
    chunks.push({ start, end, content, chunkHash: hash(content) })
    start = end
  }
  return chunks
}
