import type { WikiSection } from './wikiSections'

export const rulesHeading = 'Informações de jogo'
export function isGameSection(section: WikiSection) {
  return section.title === rulesHeading || section.title.startsWith(rulesHeading + ' · ')
}
export function ruleSections(value?: string, heading?: string): WikiSection[] {
  const content = value?.trim()
  if (!content) return []
  return [{ title: heading ? (rulesHeading + ' · ' + heading).slice(0, 120) : rulesHeading, content }]
}
export function ruleRows(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const delim = line.search(/[|:·]/)
      return delim > 0 && line.slice(delim + 1).trim()
        ? { label: line.slice(0, delim).trim(), value: line.slice(delim + 1).trim() }
        : { label: '', value: line }
    })
}
