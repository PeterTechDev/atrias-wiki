import { neonMode } from './neonMode'
import { supabase } from './supabase'

export type Member = {
  id: string
  email?: string
  updated_at?: string
  is_anonymous?: boolean
  user_metadata: { first_name?: string; last_name?: string; display_name?: string; avatar?: string }
}

export async function readProfile(signal?: AbortSignal): Promise<Member | null> {
  const res = await fetch('/api/wiki/profile', { cache: 'no-store', signal })
  if (!res.ok) throw new Error('Profile unavailable')
  return res.json()
}

export async function memberHeaders(expectedId?: string): Promise<Record<string, string>> {
  if (neonMode) {
    // The HTTP-only session cookie authenticates. The ID only guards against switching accounts.
    return expectedId ? { 'X-Wiki-Account': expectedId } : {}
  }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.is_anonymous || (expectedId && expectedId !== session.user.id)) {
    throw new Error('Sua sessão expirou. Entre novamente e tente salvar.')
  }
  return { authorization: `Bearer ${session.access_token}` }
}

export async function neonClient() {
  const { createAuthClient } = await import('better-auth/client')
  return createAuthClient()
}

export async function saveProfile(id: string, profile: Member['user_metadata']) {
  const res = await fetch('/api/wiki/profile', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...profile }),
  })
  if (!res.ok) throw new Error('Profile update failed')
}

export async function uploadMedia(file: File, bucket: 'avatars' | 'wiki-media') {
  const res = await fetch('/api/wiki/media', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucket, size: file.size, type: file.type }),
  })
  if (!res.ok) throw new Error('Não foi possível preparar a imagem.')
  const { uploadUrl, url } = await res.json()
  const upload = await fetch(uploadUrl, {
    method: 'PUT', body: file, headers: { 'Content-Type': file.type },
  })
  if (!upload.ok) throw new Error('Não foi possível enviar a foto.')
  return url as string
}
