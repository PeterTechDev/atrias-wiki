import { z } from 'zod'

export const labels = {
  character: 'Personagem',
  place: 'Lugar',
  item: 'Item',
  faction: 'Facção',
  lore: 'Conhecimento',
  monster: 'Criatura',
  deity: 'Divindade',
  other: 'Outros',
}
const paths = {
  character: 'characters',
  place: 'places',
  item: 'items',
  faction: 'factions',
  lore: 'lore',
  monster: 'monsters',
  deity: 'deities',
  other: 'others',
}
export const kinds = ['character', 'place', 'item', 'faction', 'lore', 'monster', 'deity', 'other'] as const
export type Kind = (typeof kinds)[number]
export const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const pageUrl = (type: Kind, slug: string) => '/' + paths[type] + '/' + slug
const text = (n: number) => z.string().trim().min(1).max(n)
const proposal = z.object({ type: z.enum(kinds), name: text(160), note: z.string().trim().max(4000) })
export const recordSchema = proposal.extend({
  rules: z.string().max(4000).optional(),
  action: z.enum(['create', 'append', 'link', 'skip']),
  id: z.string().uuid().nullable(),
  revision: z.number().int().positive().nullable(),
})
export const draftSchema = z.object({
  rules: z.string().max(4000).optional(),
  title: text(120),
  story: text(24000),
  records: z.array(recordSchema).max(15),
})
export const responseSchema = draftSchema.omit({ records: true }).extend({
  reply: text(1200),
  records: z.array(proposal).max(15),
})
export const reviseSchema = z.object({
  focus: proposal
    .pick({ name: true, type: true })
    .extend({ action: z.enum(['create', 'append']) })
    .optional(),
  original: text(24000),
  question: text(1200).optional(),
  draft: draftSchema.nullable(),
  instruction: z.string().trim().max(4000),
  history: z.array(z.object({ question: text(1200), answer: text(4000) })).max(8),
})
export const publishSchema = draftSchema.extend({
  approved: z.literal(true),
  chapter: z
    .object({ campaign: text(100), number: z.number().int().min(1).max(99999), date: z.iso.date() })
    .nullable(),
})
export type Draft = z.infer<typeof draftSchema>
export type Change = Draft['records'][number]
export type Revision = z.infer<typeof reviseSchema>
export type Entry = { id: string; revision: number; name: string; type: Kind; slug: string }
export const engines = ['openai', 'claude', 'gemini', 'vertex', 'local'] as const
export type Engine = (typeof engines)[number]
export const engineNames = {
  openai: 'OpenAI',
  claude: 'Claude',
  gemini: 'Gemini',
  vertex: 'Vertex AI · Gemini',
  local: 'Modo local',
}
export type Narrator = 'off' | 'device' | 'windows' | 'elevenlabs'
export type Catalog = {
  canReadArchive?: boolean
  entries: Entry[]
  campaigns: { name: string; slug: string; next: number; initial?: boolean }[]
  draftModel?: string
  engines: { id: Engine; model: string; enabled: boolean }[]
  preferredMic?: string
  windows: boolean
  elevenlabs: boolean
  audio: 'local' | 'vertex' | 'openai' | 'off'
}
export type Result = { name: string; href: string }

export function reference(e: Entry, note = ''): Change {
  return { type: e.type, name: e.name, id: e.id, revision: e.revision, note, action: 'link' }
}

export function resolveRecords(
  records: z.infer<typeof proposal>[],
  entries: Entry[],
  previous: Change[] = [],
) {
  const result: Change[] = []
  for (const p of records) {
    const key = slugify(p.name)
    if (!key) continue
    const old = previous.find((r) => r.type === p.type && slugify(r.name) === key)
    const hits = entries.filter((e) => e.type === p.type && (slugify(e.name) === key || e.slug === key))
    const row: Change = old
      ? { ...old, note: p.note }
      : hits.length === 1
        ? reference(hits[0], p.note)
        : { ...p, id: null, revision: null, action: 'skip' }
    if (!result.some((r) => (r.id ? row.id === r.id : slugify(r.name) === key))) result.push(row)
  }
  for (const old of previous) {
    if (!result.some((r) => r.type === old.type && r.name === old.name))
      result.push({ ...old, action: 'skip' })
  }
  return result.slice(0, 15)
}

export function localRevision(input: Revision, entries: Entry[]) {
  const { draft, original, instruction } = input
  if (input.focus && !draft)
    return {
      draft: {
        title: input.focus.action === 'append' ? 'Novas informações' : input.focus.name.slice(0, 120),
        story: original,
        records: [],
      },
      reply:
        'Anotei suas palavras sobre ' +
        input.focus.name +
        '. O que deseja ajustar antes de conferir a página?',
    }
  const current: Draft = draft
    ? structuredClone(draft)
    : {
        title:
          original
            .split(/[.!?\n]/)[0]
            .slice(0, 100)
            .trim() || 'Crônica de Átrias',
        story: original,
        records: [],
      }
  let reply = 'Guardei suas palavras. Confira as referências e escolha quais páginas devo alterar.'
  if (draft) {
    const cmd = instruction
      .trim()
      .replace(/^thaveus[,\s]+/i, '')
      .replace(/[.!]$/, '')
    const pending = input.question?.match(/Quer criar uma ficha para “([^”]+)”/)
    if (pending && /^(sim|pode criar|pode sim|não|nao)$/i.test(cmd)) {
      const suggestion = current.records.find((r) => r.name === pending[1] && !r.id)
      if (suggestion) {
        const accepted = !/^n/i.test(cmd)
        suggestion.action = accepted ? 'create' : 'skip'
        return {
          draft: current,
          reply: accepted
            ? 'Separei a ficha para a sua aprovação. Confira o texto antes de publicar.'
            : 'Deixei a ficha de fora.',
        }
      }
    }
    const requested = cmd.match(
      /^(?:crie|criar|registre|adicione)\s+(?:a |uma )?ficha (?:de |da |do |para )?(.+)$/i,
    )
    const target = requested && current.records.find((r) => slugify(r.name) === slugify(requested[1]))
    if (requested) {
      if (!target) return { draft, reply: 'Qual ficha? Use o nome completo de uma das sugestões abaixo.' }
      target.action = target.id ? 'append' : 'create'
      return {
        draft: current,
        reply: 'Marquei “' + target.name + '” para revisão. Confira o texto da ficha antes de aprovar.',
      }
    }
    const replace = cmd.match(
      /^(?:troque|troca|trocar|mude|substitua|substituir)\s+(.+?)\s+(?:por|para)\s+(.+)$/i,
    )
    const title = cmd.match(/^(?:título|titulo|mude o título para|altere o título para)[: ]+\s*(.+)$/i)
    const add = instruction.match(/^(?:adicione|acrescente|inclua)[: ]+\s*([\s\S]+)$/i)
    const remove = cmd.match(/^(?:remova|retire|apague)\s+(.+)$/i)
    if (title) current.title = title[1]
    else if (add) current.story += '\n\n' + add[1]
    else if (replace || remove) {
      const from = (replace || remove)![1].replace(/^["“]|["”]$/g, '')
      const to = replace ? replace[2].replace(/^["“]|["”]$/g, '') : ''
      const pattern = new RegExp(from.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'gi')
      if (
        !from ||
        ![current.title, current.story, ...current.records.map((r) => r.note)].some(
          (s) => s.search(pattern) >= 0,
        )
      )
        return { draft, reply: 'Não encontrei esse trecho. Copie as palavras exatas ou edite diretamente.' }
      const edit = (s: string) => s.replace(pattern, () => to).trim()
      current.title = edit(current.title) || draft.title
      current.story = edit(current.story)
      current.records.forEach((r) => {
        r.note = edit(r.note)
        if (!r.id) r.name = edit(r.name) || r.name
      })
    } else
      return {
        draft,
        reply:
          'Neste modo posso seguir pedidos como “Troque cobre por prata”, “Remova o trecho”, “Acrescente uma frase” ou “Título: A descoberta”.',
      }
    reply = 'Ajustei o rascunho. Confira também as fichas e os vínculos antes de aprovar.'
  }
  if (input.focus) return { draft: current, reply: 'Ajustei o texto. Quer mudar mais alguma coisa?' }
  const words = '-' + slugify(current.story) + '-'
  const names = entries.map((e) => slugify(e.name).split('-')[0])
  for (const e of entries) {
    if (current.records.length >= 15) break
    if (current.records.some((r) => r.id === e.id)) continue
    const name = slugify(e.name)
    const first = name.split('-')[0]
    const exact = words.includes('-' + name + '-')
    if (
      !exact &&
      !(
        e.type === 'character' &&
        first.length >= 4 &&
        words.includes('-' + first + '-') &&
        names.indexOf(first) === names.lastIndexOf(first)
      )
    )
      continue
    const sentence = current.story
      .split(/(?<=[.!?])\s+/)
      .find((s) => ('-' + slugify(s) + '-').includes('-' + (exact ? name : first) + '-'))
    const row = reference(e, sentence?.slice(0, 4000) || '')
    if (!exact) row.action = 'skip'
    current.records.push(row)
  }
  // Suggestions from explicit acquisitions stay unchecked until the player selects them.
  const item = current.story.match(
    /(?:encontrou|achou|obteve|recebeu|comprou|pegou)\s+(?:um|uma)\s+([\p{L}-]+(?:\s+(?:de|da|do)\s+[\p{L}-]+)?)/iu,
  )
  if (item && current.records.length < 15) {
    const name = item[1][0].toUpperCase() + item[1].slice(1)
    if (
      !current.records.some((r) => slugify(r.name) === slugify(name)) &&
      !entries.some((e) => slugify(e.name) === slugify(name))
    ) {
      const note = current.story.split(/(?<=[.!?])\s+/).find((s) => s.includes(item[0])) || ''
      current.records.push({
        id: null,
        revision: null,
        name,
        type: 'item',
        action: 'skip',
        note: note.slice(0, 4000),
      })
      reply += ' Quer criar uma ficha para “' + name + '”? Responda sim ou não.'
    }
  }
  return { draft: draftSchema.parse(current), reply }
}
