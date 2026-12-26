import type { Entry } from './thaveus'

// Combine public index names with the setting's documented vocabulary.
export function speechVocabulary(entries: Pick<Entry, 'type' | 'name'>[], campaigns: { name: string }[]) {
  const names = new Set<string>()
  function add(value: string) {
    const name = value.normalize('NFC').trim().replace(/\s+/g, ' ')
    if (name.length <= 100 && /^\p{Lu}[\p{L}\p{M}\d ’'-]+$/u.test(name)) names.add(name)
  }
  add('Átrias')
  add('Thaveus')
  add('Pengram')
  for (const { name } of campaigns) {
    add(name.replace(/^(?:Os?|As?) /i, ''))
    add(name)
  }
  // Interleave types so the limited Whisper prompt isn't just the first
  // characters alphabetically. Longer proper names help separate syllables.
  const groups = new Map<string, string[]>()
  for (const { name, type } of entries) {
    if (!groups.has(type)) groups.set(type, [])
    groups.get(type)!.push(name)
  }
  for (const group of groups.values()) group.sort((a, b) => Number(b.includes(' ')) - Number(a.includes(' ')))
  for (let i = 0; i < entries.length && names.size < 4000; i++) {
    let more = false
    for (const group of groups.values()) {
      if (i < group.length) {
        add(group[i])
        more = true
      }
    }
    if (!more) break
  }
  return [...names]
}

// Prefer a distinctive spelling only in the active entry, never in the shared glossary.
export function restoreFocus(text: string, focus: string, names: string[]) {
  if (!focus) return text
  const fold = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const key = (word: string) =>
    fold(word)
      .replace(/c(?=[aou])/g, 'k')
      .replace(/y/g, 'i')
      .replace(/aa/g, 'a')
  const first = focus.split(/\s+/)[0]
  if (!/^\p{Lu}[\p{L}\p{M}]{4,}$/u.test(first)) return text
  const known = new Set(names.map((name) => fold(name.split(/\s+/)[0])))
  const sound = key(first)
  return text.replace(/[\p{L}\p{M}\p{N}_]+/gu, (word) => {
    if (key(word) !== sound) return word
    if (fold(word) === fold(first)) return /^\p{Lu}/u.test(word) ? first : word
    if (known.has(fold(word))) return word
    return /^\p{Lu}/u.test(word) || /aa/i.test(first) ? first : word
  })
}

// The Pengram village guide is indexed in CONTENT_INVENTORY.md, but the village
// has no standalone entry yet. These are observed transcription variants only.
const pengramVariants = new Set([
  'pengram',
  'pengran',
  'pengrun',
  'pengrum',
  'pemgram',
  'pemgrun',
  'pemgruno',
  'pengruno',
])
const foldName = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
function pronunciation(s: string) {
  return foldName(s)
    .replace(/y/g, 'i')
    .replace(/c(?=[aou])/g, 'k')
    .replace(/z/g, 's')
    .replace(/([sl])\1/g, '$1')
    .replace(/aa/g, 'a')
    .replace(/th/g, 't')
    .replace(/[mn]$/, 'm')
}

type NamedEntry = Pick<Entry, 'name' | 'type'>
export function restoreWikiNames(text: string, entries: NamedEntry[], focus = '') {
  const exact = new Set<string>()
  const sounds = new Map<string, Set<string>>()
  const add = (word: string) => {
    const key = pronunciation(word)
    if (!sounds.has(key)) sounds.set(key, new Set())
    sounds.get(key)!.add(word)
  }
  const words = /[\p{L}\p{M}\p{N}_]+/gu
  for (const { name, type } of entries) {
    for (const token of name.match(words) ?? []) {
      exact.add(foldName(token))
      // Avoid guessing articles, short words or arbitrary words from page titles.
      if ((type === 'place' || type === 'character') && /^\p{Lu}\p{Ll}{4,}$/u.test(token)) add(token)
    }
  }
  for (const token of focus.match(words) ?? []) exact.add(foldName(token))
  add('Pengram')
  const corrections = new Set<string>()
  const restored = text.replace(words, (word) => {
    const key = foldName(word)
    if (exact.has(key)) return word
    const village = pengramVariants.has(key)
    if (!village && !/^\p{Lu}\p{L}{4,}$/u.test(word)) return word
    const matches = new Set(sounds.get(pronunciation(word)))
    if (village) matches.add('Pengram')
    if (matches.size !== 1) return word
    const [name] = matches
    if (name !== word) corrections.add(word + ' → ' + name)
    return name
  })
  return { text: restored, corrections: [...corrections] }
}
