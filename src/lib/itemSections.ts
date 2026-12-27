import type { ItemData } from '@/types/entities'
import type { WikiSection } from './wikiSections'
import { isGameSection, ruleRows, rulesHeading } from './gameRules'

// Keep authored variants separate and merge structured fields into the general disclosure.
export function itemSections(data: ItemData, sections: WikiSection[]): WikiSection[] {
  const story = sections.filter(section => !isGameSection(section))
  const groups = new Map<string, string[]>([[rulesHeading, []]])
  const seen = new Set<string>()
  const key = (value: string) => value.trim().toLocaleLowerCase('pt-BR')
  function add(title: string, label: string, value: string) {
    const field = key(label)
    const text = key(value)
    if (!text || (field === 'tipo' && text === key(data.type || 'Item')) ||
        (field === 'raridade' && text === key(data.rarity || 'Comum'))) return
    const id = JSON.stringify([title, field, text])
    if (seen.has(id)) return
    seen.add(id)
    if (!groups.has(title)) groups.set(title, [])
    groups.get(title)!.push(label ? `${label} | ${value.trim()}` : value.trim())
  }

  const authored = sections.filter(isGameSection)
  for (const { title, content } of authored) {
    for (const { label, value } of ruleRows(content)) add(title, label, value)
  }
  if (typeof data.attunement === 'boolean' &&
      !authored.some(section => section.title === rulesHeading &&
        ruleRows(section.content).some(row => key(row.label) === 'sintonização'))) {
    add(rulesHeading, 'Sintonização', data.attunement ? 'Necessária' : 'Dispensada')
  }
  for (const [label, values] of [['Propriedade', data.properties], ['Efeito', data.effects]] as const) {
    if (Array.isArray(values)) {
      for (const value of values) if (typeof value === 'string') add(rulesHeading, label, value)
    }
  }
  return [...story, ...Array.from(groups, ([title, lines]) => ({ title, content: lines.join('\n') }))
    .filter(section => section.content)]
}
