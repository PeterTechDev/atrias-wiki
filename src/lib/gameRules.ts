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
export function missingDice(original: string, rules = '') {
  const dice = (s: string) =>
    s
      .toLowerCase()
      .match(/\b\d+\s*d\s*\d+\b/g)
      ?.map((d) => d.replace(/\s/g, '')) ?? []
  const available = new Set(dice(rules))
  return [...new Set(dice(original))].filter((d) => !available.has(d))
}

// Catch common implied consequences even when the editor overlooks an adjective.
// Match whole words and distinguish a denied effect from a confirmed one.
const effectWords =
  /(?<![\p{L}\p{N}])(?:clarão|clarões|lampejos?|estampidos?|estrondos?|ofusc(?:ante[s]?|a|am|ar|ou|ando)|cegantes?|cegueira|ensurdecedor(?:a|es|as)?|ensurdec(?:e|em|er|eu|endo)|paralis(?:antes?|a|am|ou|ar|ando)|atordo(?:antes?|a|am|ou|ar|ando)|hipnotiz(?:antes?|a|am|ou|ar|ando)|sufocantes?|incapacitantes?|corrosiv[oa]s?|petrificantes?|incendiári[oa]s?)(?![\p{L}\p{N}])/giu

function effectClaims(text: string) {
  const normalized = text.normalize('NFC').toLowerCase()
  return Array.from(normalized.matchAll(effectWords), (match) => {
    const prefix = normalized.slice(Math.max(0, match.index - 50), match.index)
    const denied = /(?:^|\s)(?:não|nunca|sem|nem)(?:\s+\p{L}+){0,2}\s+$/u.test(prefix)
    const word = match[0]
    return { word, key: (denied ? 'negado:' : 'afirmado:') + word }
  })
}

export function factualWarnings(original: string, story: string) {
  const warnings: string[] = []
  // Check the same participle and agent, so an unrelated past event remains valid.
  for (const match of story.matchAll(/\b(?:ter sido|foi|era|foram|eram)\s+(\p{L}+[ai]d[oa]s?\s+pel[oa]s?\s+\p{L}+(?:\s+\p{Lu}\p{L}*)?)/gu)) {
    const relation = match[1].toLowerCase()
    const source = original.toLowerCase()
    if (['ser', 'é', 'são'].some((verb) => source.includes(verb + ' ' + relation)) &&
        !['foi', 'era', 'ter sido', 'foram', 'eram'].some((verb) => source.includes(verb + ' ' + relation)))
      warnings.push('O relato mantém esta relação no presente. Preserve o vínculo atual em voz ativa · ' + match[0])
  }
  const scope = /(?:ganh(?:ou|aram|a) o mundo|por todo o mundo|em todos os (?:reinos|cantos)|aos quatro ventos|por toda a terra|mundialmente|universalmente)/iu
  if (scope.test(story) && !scope.test(original))
    warnings.push('A fonte não estabelece alcance mundial. Remova a ampliação sem apagar o reconhecimento relatado.')
  const effects = effectClaims(story)
  if (effects.length) {
    const supported = new Set(effectClaims(original).map((e) => e.key))
    const added = [...new Set(effects.filter((e) => !supported.has(e.key)).map((e) => e.word))]
    if (added.length)
      warnings.push(
        'Efeito sem confirmação no relato · ' +
          added.join(', ') +
          '. Descrever apenas o fenômeno relatado, sem sugerir consequências adicionais.',
      )
  }
  const frequencies = story.match(/\b(?:com frequência|frequentemente|diariamente|regularmente|todos os dias|a cada manhã|todas as noites|habitualmente|costumava|costuma)\b/giu) ?? []
  for (const phrase of new Set(frequencies)) {
    if (!original.toLowerCase().includes(phrase.toLowerCase()))
      warnings.push('Frequência não declarada · ' + phrase + '. Retomar o tempo verbal e a relação explícita do relato sem quantificar o hábito.')
  }
  for (const relation of ['antes de', 'depois de', 'desde então', 'a partir daquele dia', 'anos mais tarde']) {
    if (story.toLowerCase().includes(relation) && !original.toLowerCase().includes(relation))
      warnings.push('Ordem temporal sem confirmação · ' + relation + '. Mantenha os acontecimentos sem presumir quando ocorreram um em relação ao outro.')
  }
  const source = story.match(
    /crônicas militares|registros históricos|segundo (?:os )?relatos|dizem os bardos|entre os registros|conta-se que/iu,
  )
  if (source && !original.toLowerCase().includes(source[0].toLowerCase()))
    warnings.push('Remover referência sem fonte a “' + source[0] + '”.')
  const extras =
    story.match(
      /\b(?:dimensões|proporções|investida|rastro|fileiras|metal|aço|bronze|ferro|linhagens?|forjad[oa]s?|artífices|mestres de Átrias)\b/giu,
    ) ?? []
  const unsupported = [
    ...new Set(extras.filter((word) => !original.toLowerCase().includes(word.toLowerCase()))),
  ]
  if (unsupported.length) warnings.push('Conferir detalhes ausentes no relato · ' + unsupported.join(', '))
  if (
    /(?:entre os (?:membros|integrantes)|nas fileiras|reconhecid[oa] (?:por todos|pelos))/iu.test(story) &&
    !/(?:entre os (?:membros|integrantes)|nas fileiras|reconhecid[oa] (?:por todos|pelos))/iu.test(original)
  )
    warnings.push('Não atribuir reconhecimento a um grupo sem fonte.')
  // In dictated text, a repeated title followed by a false start is not proof of two people.
  for (const pair of story.matchAll(
    /\b(comandante|rei|rainha|general|capitão|mestre|mestra|senhor|senhora)\s+(\p{L}+)[, ]+e\s+(?:[oa]\s+)?\1\s+(\p{L}+)/giu,
  )) {
    const [, role, first, other] = pair
    if (
      original.toLowerCase().includes((role + ' ' + first + ', ' + role + ' ' + other).toLowerCase()) &&
      !original.toLowerCase().includes(pair[0].toLowerCase())
    )
      warnings.push(
        'Possível recomeço de fala. Verificar se existe um segundo portador antes de incluir ' + other + '.',
      )
  }
  for (const match of original.matchAll(
    /\b(\p{L}{4,})\s+(\p{Lu}\p{L}+),\s+\1\s+(\p{Lu}\p{L}+)[.!?]+\s+(?:[^\p{Script=Latin}\s\d]|[A-ZÉÁÍÓÚ])/gu,
  )) {
    const [, role, first, other] = match
    if (story.includes(first + ' e ' + other) && !original.includes(first + ' e ' + other))
      warnings.push(
        'Possível fala truncada após a repetição de ' +
          role +
          '. Não incluir ' +
          other +
          ' como outra pessoa sem confirmação.',
      )
  }
  return warnings
}

const inverseCommand = /(?:novo|outro|segundo|mesmo) comando|comando (?:para |de )?(?:desativ|apagar|encerrar)|(?:apag|desativ|exting|cess)[^.!?\n]{0,48}\bcomando/iu

export function narrativeWarnings(original: string, story: string) {
  const warnings = factualWarnings(original, story)
  if (inverseCommand.test(story) && !inverseCommand.test(original))
    warnings.push('Não deduzir um comando inverso. Retire o procedimento de encerramento da prosa.')
  const mechanics = story.match(
    /\b(?:\d+\s*d\s*\d+|(?:\d+|dois|três|cinco|dez|onze|doze|treze|quatorze|quinze|vinte|trinta|quarenta|cinquenta|sessenta|oitenta|cem|cento)\s+(?:pés|metros|rodadas|turnos)|raio de|aç(?:ão|ões) b[oô]nus|raridade|sintonização|luz plena|dano (?:extra|adicional))\b/iu,
  )
  if (mechanics)
    warnings.push(
      'Mover “' +
        mechanics[0] +
        '” para as informações de jogo. Descrever o efeito sem medidas ou regras na narrativa.',
    )
  return warnings
}

export function ruleWarnings(original: string, story: string, rules = '') {
  const warnings = narrativeWarnings(original, story)
  const missing = missingDice(original, rules)
  if (missing.length)
    warnings.push('Conferir os dados do relato que ficaram fora das regras · ' + missing.join(', '))
  if (/(?:cada|por) acerto/i.test(original) && !/acert|ating|golpe/i.test(rules))
    warnings.push('Incluir nas regras a condição de dano por acerto.')
  if (/(?:categoria|tipo)\s*[|:·]\s*(?:item|arma(?: mágica)?)\s*$/im.test(rules) && /espada/i.test(original))
    warnings.push('Especificar a categoria da arma conforme o relato.')
  if (
    /outra ação bônus/i.test(original) &&
    !/(?:desativ|apagar|duração|exting)[^\n]*ação bônus|ação bônus[^\n]*(?:desativ|apagar|exting)/i.test(
      rules,
    )
  )
    warnings.push('Conferir a ação bônus de desativação nas regras.')
  if (/outra ação bônus/i.test(original) && /(?:soltar|guardar|embainhar)[^\n]*ação bônus/i.test(rules))
    warnings.push('Separar o custo de apagar voluntariamente das condições automáticas de término.')
  if (
    /enquanto (?:estiver |está )?(?:em chamas|aces[ao])/iu.test(original) &&
    /(?:dano|acerto)/i.test(original) &&
    !/(?:enquanto|aces[ao]|em chamas|inflamad|ativ[oa])/i.test(rules)
  )
    warnings.push('Conferir a condição do dano enquanto o efeito estiver ativo.')
  if (inverseCommand.test(rules) && !inverseCommand.test(original))
    warnings.push(
      'Conferir se o relato exige comando para encerrar o efeito. Não deduzir a partir da ativação.',
    )
  const units = (text: string) =>
    (text.toLowerCase().match(/\b\d+(?:[.,]\d+)?\s*(?:metros?|m|pés|km|rodadas?|turnos?)\b/gu) ?? []).map(
      (v) => v.replace(/metros?$/, 'm').replace(/\s/g, ''),
    )
  const supplied = new Set(units(rules))
  const omitted = [...new Set(units(original))].filter((u) => !supplied.has(u))
  if (omitted.length) warnings.push('Conferir as medidas ausentes nas regras · ' + omitted.join(', '))
  return warnings
}

// Explicit stat lines are more reliable than a model's paraphrase on initial import.
export function preserveRuleLines(original: string, generated = '') {
  // Some structured responses put multiple labelled fields on the same line.
  const rows = ruleRows(generated.replace(/[.,;]\s*(?=[\p{L}][\p{L} ()-]{1,34}\s*\|)/gu, '\n'))
  const groups = [
    /^(?:ativação|acionamento)$/iu,
    /^(?:iluminação|luz)$/iu,
    /^(?:duração|desativação|encerramento|término)(?: voluntári[oa]| automátic[oa])?$/iu,
    /^(?:dano(?: de [\p{L}]+)? (?:extra|adicional|bônus))$/iu,
  ]
  const lines = [...original.matchAll(/^\s*[-•*]\s*([^:\n]{2,32}):\s*([^\r\n]{1,500})$/gmu)]
  if (lines.length < 2) return generated
  for (const pattern of groups) {
    const matches = lines.filter((m) => pattern.test(m[1].trim()))
    if (matches.length !== 1) continue
    const [, label, source] = matches[0]
    const indices = rows.flatMap((r, i) => {
      const property = r.label.replace(/^(?:custo|condiç(?:ão|ões)|modo|forma) (?:de|para) /iu, '').replace(/^efeito(?: contínuo| adicional| extra)?\s*\(([^()]+)\)$/iu, '$1').trim()
      // Compare the effect itself when the model supplies a generic heading.
      const damage = (text: string) =>
        text.match(/\b\d+d\d+\s+(?:de\s+)?dano(?:\s+(?:extra|adicional))?\s+de\s+[\p{L}]+/iu)?.[0]
          .toLowerCase().replace(/\s+(?:extra|adicional)\s+/gu, ' ')
      const effect = damage(r.value)
      const sameEffect = /^(?:efeito|bônus)(?: adicional| extra)?$/iu.test(property) &&
        !!effect && effect === damage(source) && !/[;,]|\be também\b/iu.test(r.value)
      const sameBonus = /dano/i.test(label) && (/^dano(?: de |$)/iu.test(property) || sameEffect) &&
        /(?:extra|adicional|por acerto|cada acerto)/iu.test(r.value) &&
        /\d+d\d+/iu.test(r.value) && missingDice(r.value,source).length === 0
      // For an unspecific heading, match a complete description already contained in the source.
      const terms = (s: string) => (s.toLowerCase().match(/[\p{L}\d]+/gu) ?? [])
        .filter((word) => !/^(?:a|o|de|em|e|um|uma|por|ao)$/u.test(word))
      const words = terms(r.value)
      const available = terms(source)
      const covered = /^efeito(?: contínuo| adicional| extra)?$/iu.test(property) &&
        words.length >= 4 && words.every((word) => {
          const at = available.indexOf(word)
          if (at < 0) return false
          available.splice(0, at + 1)
          return true
        })
      // Match a qualified label only when the author already supplied that condition.
      const qualified = property.match(/^(.+?)\s*\(([^()]+)\)$/u)
      const sameCondition = qualified && pattern.test(qualified[1].trim()) &&
        terms(qualified[2]).length > 0 && terms(qualified[2]).every((term) =>
          terms(original).includes(term)) &&
        terms(r.value).filter((term) => /\d/u.test(term)).every((term) => terms(source).includes(term))
      return pattern.test(property) || sameBonus || covered || sameCondition ? [i] : []
    })
    let value = source.trim()
    const previous = indices.map((i) => rows[i].value).join(' ')
    if (missingDice(previous, value).length) continue
    if (/dano/i.test(label) && /(?:cada|por) acerto/iu.test(original) && !/acert|ating|golpe/iu.test(value)) {
      if (
        !original
          .split(/[.\n]/)
          .some(
            (line) =>
              /acerto/iu.test(line) && /\d+d\d+/iu.test(line) && value.includes(line.match(/\d+d\d+/iu)![0]),
          )
      )
        continue
      value = value.replace(/[.]$/, '') + ' a cada acerto.'
    }
    for (const i of indices.slice().reverse()) rows.splice(i, 1)
    rows.splice(indices[0] ?? rows.length, 0, { label: label.trim(), value })
  }
  const result = rows.map((r) => (r.label ? r.label + ' | ' + r.value : r.value)).join('\n')
  return result.length <= 4000 ? result : generated
}
