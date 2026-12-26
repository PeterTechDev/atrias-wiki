import { slugify } from './thaveus'

// A small conservative check, independent of the provider. Never infer a source.
const unverified =
  /\b(?:ningu[eé]m (?:conferiu|verificou|confirmou|viu)|n[aã]o (?:foi (?:confirmad[oa]|verificad[oa])|conferimos|confirmamos|verificamos)|sem confirma[cç][aã]o)\b/iu
const uncertain =
  /\b(?:ach(?:ou|ava|o|amos|aram)|sup[oô]s|supunha|supomos|acredit(?:a|ava|ou|o|am)|imagin(?:ou|ava|o)|suspeit\w*|parec(?:e|ia|eu)|aparentemente|talvez|possivelmente|poderia|provavelmente|boato|rumor|dizem|teria|n[aã]o (?:sabemos|sei|se sabe|tinha certeza)|sem certeza|segundo|na opini[aã]o)\b/iu
const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean)
const terms = (s: string) =>
  new Set(
    slugify(s)
      .split('-')
      .filter(
        (t) =>
          t.length >= 4 &&
          !['para', 'como', 'essa', 'esse', 'isso', 'aquele', 'estava', 'seria', 'quando'].includes(t),
      ),
  )
export function missingDoubts(source: string, draft: string) {
  const output = sentences(draft)
  return sentences(source).filter((line) => {
    if (unverified.test(line)) return !output.some((s) => unverified.test(s))
    if (!uncertain.test(line)) return false
    const words = terms(line)
    if (!words.size) return false
    let best = 0
    let preserved = false
    for (const candidate of output) {
      const common = [...terms(candidate)].filter((w) => words.has(w)).length
      if (common > best) {
        best = common
        preserved = uncertain.test(candidate)
      }
    }
    return !preserved
  })
}

export function preserveDoubts(source: string, story: string) {
  const missing = missingDoubts(source, story)
  if (!missing.length) return story
  let result = story
  for (const quote of missing) {
    if (unverified.test(quote)) {
      const lines = sentences(source)
      const previous = lines[lines.indexOf(quote) - 1]
      if (previous && result.includes(previous))
        result = result.replace(previous, () => previous + ' ' + quote)
      else if (lines.at(-1) === quote) result = result.trimEnd() + ' ' + quote
      continue
    }
    const words = terms(quote)
    const matches = sentences(result).filter((s) => [...terms(s)].filter((w) => words.has(w)).length >= 2)
    if (matches.length !== 1 || uncertain.test(matches[0])) continue
    result = result.replace(matches[0], () => quote)
  }
  return result
}
