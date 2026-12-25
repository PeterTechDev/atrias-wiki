function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function filterFavorites<T extends { name: string; type: string }>(
  items: T[], query: string, type: string, order: string,
) {
  const term = normalize(query.trim())
  const matches = items.filter(item =>
    (!type || item.type === type) && (!term || normalize(item.name).includes(term))
  )
  if (order === 'name') matches.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return matches
}
