export type WikiMemberLookup =
  | { state: 'member'; user: { id: string } }
  | { state: 'absent' }
  | { state: 'unavailable' }

export async function lookupNeonMember(req: Request, currentUser: () => Promise<{ id: string } | null>): Promise<WikiMemberLookup> {
  try {
    const user = await currentUser()
    const expected = req.headers.get('X-Wiki-Account')
    if (!user || (expected && user.id !== expected)) return { state: 'absent' }
    return { state: 'member', user }
  } catch {
    return { state: 'unavailable' }
  }
}

export async function classifyWikiMember(req: Request): Promise<WikiMemberLookup> {
  const { neonUser, sameOrigin } = await import('./neonServer')
  if (req.method !== 'GET' && !sameOrigin(req)) return { state: 'absent' }
  return lookupNeonMember(req, neonUser)
}

export async function getWikiMember(req: Request) {
  const lookup = await classifyWikiMember(req)
  return lookup.state === 'member' ? lookup.user : null
}

export function wikiEditingDisabled() {
  return process.env.WIKI_EDITING_ENABLED === 'false'
}
