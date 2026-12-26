import { memberHeaders } from '@/lib/memberClient'

export async function favoriteRequest(userId: string, path = '', method = 'GET') {
  const response = await fetch(`/api/wiki/favorites${path}`, {
    method, cache: 'no-store', headers: await memberHeaders(userId),
  })
  if (!response.ok) throw new Error('Favorites request failed')
  return response.json()
}
