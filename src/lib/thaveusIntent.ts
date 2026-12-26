import { slugify, type Entry, type Kind } from './thaveus'

const cues: [Kind, RegExp][] = [
  ['item', /\b(item|artefato|reliquia|escudo|espada|adaga|bussola|anel|amuleto|pocao)\b/],
  ['deity', /\b(divindade|deus|deusa)\b/],
  ['place', /\b(lugar|cidade|vila|aldeia|reino)\b/],
  ['monster', /\b(monstro|criatura)\b/],
  ['faction', /\b(faccao|guilda|ordem)\b/],
  ['character', /\b(personagem|heroi|elfo|elfa|ladino|mago)\b/],
]

export function suggestSubject(raw: string, entries: Entry[], preferred?: Kind) {
  const text = raw.trim()
  if (!text) return
  const key = slugify(text).replaceAll('-', ' ')
  if (!preferred && /\b(sessao|campanha|a gente|nos chegamos|o grupo|na mesa)\b/.test(key))
    return { type: 'session' as const, name: '' }
  const cue = cues.find(([, pattern]) => pattern.test(key))?.[0]
  const named = text.match(
    /(?:chamad[oa]|nome é|se chama|atualizar|sobre)\s+(?:(?:o|a)\s+)?([^.,!?:;\n]+)/iu,
  )?.[1]
  const title = (
    named ||
    text.replace(
      /^(?:thaveus[,\s]+)?(?:(?:eu )?quero (?:registrar|criar|adicionar) |vou adicionar )?(?:um |uma |o |a )?/i,
      '',
    )
  )
    .split(
      /[.,!?:;\n]|\s+(?:é|foi|que|era|nasceu|tem|serve|aponta|agora|está|tá|encontrou|ganhou|emprestou|descobriu|fica|vive|usou|carrega|brilha)\s+/iu,
    )[0]
    .trim()
  const pool = entries.filter((e) => !preferred || e.type === preferred)
  const exact = pool.find((e) => slugify(e.name) === slugify(title))
  const firstNames = pool.filter(
    (e) => e.type === 'character' && slugify(e.name).split('-')[0] === slugify(title),
  )
  const type = preferred || exact?.type || (firstNames.length ? 'character' : cue)
  const found = exact || (firstNames.length === 1 ? firstNames[0] : undefined)
  if (
    found &&
    (!type || type === found.type) &&
    (!named || slugify(title) === slugify(found.name).split('-')[0] || exact)
  )
    return { type: found.type, name: found.name, entry: found }
  if (!type) return
  return {
    type,
    name:
      title.length <= 100 &&
      title.split(/\s+/).length <= 7 &&
      !/^(?:um |uma |eu |na |no |encontrei |achei )/i.test(title)
        ? title
        : '',
  }
}
