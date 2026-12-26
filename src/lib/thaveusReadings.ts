import type { Narrator } from './thaveus'

export function preferredVoice(
  saved: string | null,
  available: { elevenlabs: boolean; windows: boolean },
): Narrator {
  if (saved === 'off' || saved === 'device') return saved
  if (saved === 'windows') return available.windows ? 'windows' : 'off'
  return available.elevenlabs ? 'elevenlabs' : 'off'
}

// The keys are exact passages, scoped to one workshop and one configured voice.
export function passages(value: string) {
  const parts: string[] = []
  let text = value.trim()
  while (text.length > 3000) {
    const head = text.slice(0, 3000)
    let end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('\n')) + 1
    if (end < 1500) end = head.lastIndexOf(' ')
    if (end < 1500) end = /[\uD800-\uDBFF]$/.test(head) ? 2999 : 3000
    parts.push(text.slice(0, end).trim())
    text = text.slice(end).trimStart()
  }
  if (text) parts.push(text)
  return parts
}

export async function readPassages(
  text: string,
  cache: Map<string, string>,
  generate: (part: string) => Promise<string>,
) {
  const audio: string[] = []
  for (const part of passages(text)) {
    let clip = cache.get(part)
    if (!clip) {
      clip = await generate(part)
      if (!clip) throw new Error('A ElevenLabs não devolveu áudio. Tente novamente.')
      cache.set(part, clip)
    }
    audio.push(clip)
  }
  return audio
}
