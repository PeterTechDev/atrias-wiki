import { pageUrl, type Entry } from './thaveus'

// Keep links the author wrote and avoid linking a partial or ambiguous name.
export function linkMentions(text: string, entries: Entry[], allowed: (entry: Entry) => boolean) {
  const names = new Map<string, Entry[]>()
  for (const e of entries) {
    const first = e.name.split(/\s+/)[0]
    const variants = e.type === 'character' && first.length >= 4 ? [e.name, first] : [e.name]
    for (const name of new Set(variants)) {
      if (name.length < 3 || /[\[\]\\\n]/.test(name)) continue
      const group = names.get(name) ?? []
      group.push(e)
      names.set(name, group)
    }
  }
  const candidates = [...names.keys()]
    .filter((name) => text.includes(name))
    .sort((a, b) => b.length - a.length)
  if (!candidates.length) return text
  const matcher = new RegExp(
    String.raw`\[[^\]\n]*\]\([^\n)]*\)|https?:\/\/\S+|(?<![\p{L}\p{N}_])(?:` +
      candidates.map((name) => name.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('|') +
      String.raw`)(?![\p{L}\p{N}_])`,
    'gu',
  )
  const seen = new Set<string>()
  return text.replace(matcher, (label) => {
    const hits = names.get(label)
    if (hits?.length !== 1) return label
    const e = hits[0]
    if (seen.has(e.id) || !allowed(e)) return label
    seen.add(e.id)
    return '[' + label + '](' + pageUrl(e.type, e.slug) + ')'
  })
}
