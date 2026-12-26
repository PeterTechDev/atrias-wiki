import { validateWikiSections } from './wikiSections'
import { getCharacterMedia, isMediaUrl, validateCharacterMedia, type CharacterMedia } from './characterMedia'

export type PlaceSection = { title: string; content: string }
export type PlaceResident = { name: string; role?: string; description?: string; image?: string; characterSlug?: string }

// Older imports use standalone uppercase headings and single newlines.
export function parsePlaceDescription(description: string) {
  const sections: PlaceSection[] = []
  const intro: string[] = []
  for (const line of description.replace(/\r\n?/g, '\n').split('\n')) {
    const text = line.trim()
    if (/^(HIST[ÓO]RIA|GEOGRAFIA|GOVERNO|COM[ÉE]RCIO|DEFESAS|CULTURA(?: E SOCIEDADE)?|NPCS NOT[ÁA]VEIS|LOCAIS NOT[ÁA]VEIS)$/.test(text)) {
      sections.push({ title: text.charAt(0) + text.slice(1).toLocaleLowerCase('pt-BR'), content: '' })
    } else if (sections.length) {
      sections[sections.length - 1].content += `${line}\n`
    } else intro.push(line)
  }
  return { intro: intro.join('\n').trim(), sections: sections.map(section => ({ ...section, content: section.content.trim() })) }
}

export function getPlaceContent(data: { sections?: PlaceSection[] }, description: string) {
  return Array.isArray(data.sections) ? { intro: description, sections: data.sections } : parsePlaceDescription(description)
}

export function getPlaceMaps(data: { maps?: CharacterMedia[]; map?: string }) {
  return getCharacterMedia({ media: data.maps, image: data.map }).filter(item => item.type === 'image')
}

// Editorial focus is a normalized rectangle, measured from the top left.
// Only the atlas has a known coordinate system. Never crop unrelated plans.
export function atlasCrop(item: CharacterMedia | undefined, coords?: number[]) {
  if (item?.src !== '/world-map.jpg') return
  if ('focus' in item && item.focus && typeof item.focus === 'object') {
    const { x, y, width, height } = item.focus as Record<string, number>
    if ([x, y, width, height].every(Number.isFinite) && x >= 0 && y >= 0 &&
        width > 0 && height > 0 && x + width <= 1 && y + height <= 1) {
      const w = Math.round(width * 8192), h = Math.round(height * 7842)
      if (w && h) return { x: Math.round(x * 8192), y: Math.round(y * 7842), w, h }
    }
  }
  if (!coords || coords.length !== 2 || !coords.every(Number.isFinite)) return
  const [x, y] = coords
  if (x < 0 || y < 0 || x > 8192 || y > 7842) return
  return { x: Math.max(0, Math.min(x - 300, 8192 - 600)), y: Math.max(0, Math.min(y - 230, 7842 - 460)), w: 600, h: 460 }
}

export function validatePlaceData(data: Record<string, unknown>) {
  for (const key of ['type', 'region', 'population', 'government', 'climate', 'function', 'design']) {
    if (data[key] !== undefined && (typeof data[key] !== 'string' || data[key].length > 5000)) throw new Error('Use textos de até 5.000 caracteres na ficha do lugar.')
  }
  for (const key of ['media', 'maps']) {
    if (data[key] !== undefined) validateCharacterMedia(data[key])
  }
  if (Array.isArray(data.maps) && data.maps.some(item => item.type !== 'image')) throw new Error('Adicione mapas como imagens.')
  if (data.mapMarker !== undefined && data.mapMarker !== null && (typeof data.mapMarker !== 'string' || !/^[a-z0-9-]{1,160}$/.test(data.mapMarker))) throw new Error('Escolha uma localização válida no mapa.')
  if (data.notableLocations !== undefined && (!Array.isArray(data.notableLocations) || data.notableLocations.length > 100 || data.notableLocations.some(item => typeof item !== 'string' || item.length > 5000))) throw new Error('Adicione até 100 locais de interesse, com até 5.000 caracteres cada.')
  validateWikiSections(data.sections)
  if (data.residents !== undefined) {
    if (!Array.isArray(data.residents) || data.residents.length > 100) throw new Error('Adicione até 100 pessoas por lugar.')
    for (const resident of data.residents) {
      if (!resident || typeof resident.name !== 'string' || !resident.name.trim() || resident.name.length > 200) throw new Error('Informe o nome de cada pessoa (até 200 caracteres).')
      for (const key of ['role', 'description']) {
        if (resident[key] !== undefined && (typeof resident[key] !== 'string' || resident[key].length > 5000)) throw new Error('Use descrições de até 5.000 caracteres por pessoa.')
      }
      if (resident.image !== undefined && (typeof resident.image !== 'string' || (resident.image && !isMediaUrl(resident.image)))) throw new Error('Informe um endereço de imagem válido para a pessoa.')
      if (resident.characterSlug !== undefined && (typeof resident.characterSlug !== 'string' || (resident.characterSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(resident.characterSlug)) || resident.characterSlug.length > 160)) throw new Error('Escolha uma página de personagem válida.')
    }
  }
  if (JSON.stringify(data).length > 500000) throw new Error('O conteúdo do lugar excede o limite de 500.000 caracteres.')
}
