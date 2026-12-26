import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { localRevision, resolveRecords, publishSchema, type Entry } from '../src/lib/thaveus'
const gizmo: Entry = { id: crypto.randomUUID(), name: 'Gizmo', type: 'character', slug: 'gizmo', revision: 3 }
const idris: Entry = { ...gizmo, id: crypto.randomUUID(), name: 'Idris Rucandel', slug: 'idris-rucandel' }
const entries = [gizmo, idris]
const original = 'Gizmo encontrou uma chave de cobre. Idris suspeita que abra a torre.'
const input = { original, instruction: '', history: [], draft: null }
const { draft } = localRevision(input, entries)
test('Somente o nome exato recebe link. Palpite e item ficam para revisão.', () => {
  assert.deepEqual(
    draft.records.map((r) => [r.name, r.action]),
    [
      ['Gizmo', 'link'],
      ['Idris Rucandel', 'skip'],
      ['Chave de cobre', 'skip'],
    ],
  )
  assert.equal(draft.story, original)
})
test('Revisão em duas rodadas sem alterar o texto de origem', () => {
  const first = localRevision({ ...input, draft, instruction: 'Troque cobre por prata.' }, entries)
  assert.match(first.draft.story, /chave de prata/)
  assert.equal(first.draft.records[2].name, 'Chave de prata')
  const next = localRevision(
    { ...input, draft: first.draft, instruction: 'Crie a ficha de Chave de prata.' },
    entries,
  )
  assert.equal(next.draft.records[2].action, 'create')
  assert.match(next.draft.records[2].note, /prata/)
  assert.equal(draft.story, original)
  assert.equal(draft.records[2].action, 'skip')
})
test('O modelo não escolhe IDs nem aprova alterações', () => {
  const proposal = {
    name: 'Gizmo',
    type: 'character' as const,
    note: 'Texto',
    id: 'untrusted',
    action: 'append',
  }
  const [hit] = resolveRecords([proposal], entries)
  assert.equal(hit.id, gizmo.id)
  assert.equal(hit.action, 'link')
  assert.equal(resolveRecords([proposal], [])[0].action, 'skip')
  assert.equal(resolveRecords([proposal], [gizmo, { ...gizmo, id: crypto.randomUUID() }])[0].action, 'skip')
})
test('Aprovação explícita e data válida são obrigatórias', () => {
  const request = { ...draft, chapter: { campaign: 'mesa', date: '2026-12-23', number: 1 } }
  assert(!publishSchema.safeParse(request).success)
  assert(!publishSchema.safeParse({ ...request, approved: 'true' }).success)
  assert(publishSchema.safeParse({ ...request, approved: true }).success)
  assert(
    !publishSchema.safeParse({
      ...request,
      approved: true,
      chapter: { ...request.chapter, date: '2026-02-30' },
    }).success,
  )
})

test('Uma resposta curta se aplica à pergunta mais recente', () => {
  const first = localRevision(input, entries)
  const result = localRevision(
    { ...input, draft: first.draft, question: first.reply, instruction: 'Sim.' },
    entries,
  )
  assert.equal(result.draft.records[2].action, 'create')
  assert.equal(result.draft.records[1].action, 'skip')
})

test('O cliente de IA envia a pergunta pendente e desconsidera ações na resposta', async () => {
  const { revise } = await import('../src/lib/thaveusServer')
  const key = process.env.OPENAI_API_KEY
  const fetchOriginal = globalThis.fetch
  try {
    process.env.OPENAI_API_KEY = 'test'
    globalThis.fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body))
      const user = JSON.parse(payload.messages[1].content)
      assert.equal(user.question, 'Manter como hipótese?')
      assert.equal(user.instruction, 'Sim')
      assert.equal(user.draft.records[0].id, undefined)
      const content = JSON.stringify({
        title: 'A chave',
        story: original,
        reply: 'Revise a hipótese.',
        records: [{ name: 'Gizmo', type: 'character', note: 'Encontrou uma chave.', action: 'append' }],
      })
      return Response.json({ choices: [{ message: { content } }] })
    }
    const reply = await revise(
      { ...input, draft, question: 'Manter como hipótese?', instruction: 'Sim' },
      entries,
    )
    assert.equal(reply.draft.records[0].action, 'link')
    assert.equal(reply.draft.records[0].id, gizmo.id)
  } finally {
    globalThis.fetch = fetchOriginal
    if (key === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = key
  }
})

test('Claude e Gemini recebem a conversa só quando selecionados, com suas próprias credenciais', async () => {
  const { revise } = await import('../src/lib/thaveusServer')
  const saved = process.env
  const originalFetch = globalThis.fetch
  try {
    process.env = {
      ...saved,
      ANTHROPIC_API_KEY: 'anthropic-test',
      GEMINI_API_KEY: 'google-test',
      OPENAI_API_KEY: 'openai-test',
    }
    const reply = JSON.stringify({
      title: 'A chave',
      story: original,
      reply: 'Quem a encontrou?',
      records: [],
    })
    for (const provider of ['claude', 'gemini'] as const) {
      let calls = 0
      globalThis.fetch = async (url, init) => {
        calls++
        const headers = new Headers(init?.headers)
        const body = JSON.parse(String(init?.body))
        assert(!headers.has('authorization'))
        if (provider === 'claude') {
          assert.equal(String(url), 'https://api.anthropic.com/v1/messages')
          assert.equal(headers.get('x-api-key'), 'anthropic-test')
          assert(!headers.has('x-goog-api-key'))
          assert.equal(JSON.parse(body.messages[0].content).original, original)
          return Response.json({ content: [{ type: 'text', text: reply }] })
        }
        assert(String(url).startsWith('https://generativelanguage.googleapis.com/'))
        assert.equal(headers.get('x-goog-api-key'), 'google-test')
        assert(!headers.has('x-api-key'))
        const payload = JSON.parse(body.contents[0].parts[0].text)
        if (calls === 2) {
          assert.deepEqual(payload.textos, [original])
          assert(payload.fontes.includes(original))
          return Response.json({ candidates: [{ content: { parts: [{ text: '{"edits":[]}' }] } }] })
        }
        assert.equal(payload.original, original)
        return Response.json({ candidates: [{ content: { parts: [{ text: reply }] } }] })
      }
      const result = await revise(input, entries, provider)
      assert.equal(result.reply, 'Quem a encontrou?')
      assert.equal(calls, provider === 'claude' ? 1 : 2)
    }
    delete process.env.ANTHROPIC_API_KEY
    await assert.rejects(() => revise(input, entries, 'claude'), /indisponível/)
  } finally {
    process.env = saved
    globalThis.fetch = originalFetch
  }
})
test('ElevenLabs recebe apenas a resposta. Falha ou voz ausente mantém a revisão sem áudio', async () => {
  const { narrate } = await import('../src/lib/thaveusProviders')
  const saved = process.env
  const originalFetch = globalThis.fetch
  try {
    process.env = { ...saved, ELEVENLABS_API_KEY: 'voice-test', ELEVENLABS_VOICE_ID: 'scribe' }
    let calls = 0
    globalThis.fetch = async (url, init) => {
      calls++
      assert.equal(new URL(String(url)).pathname, '/v1/text-to-speech/scribe')
      assert.equal(new Headers(init?.headers).get('xi-api-key'), 'voice-test')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        text: 'Posso escrever?',
        model_id: 'eleven_multilingual_v2',
      })
      return calls === 1
        ? new Response('mp3', { headers: { 'content-type': 'audio/mpeg' } })
        : new Response('', { status: 429 })
    }
    assert.equal(await narrate('Posso escrever?'), 'data:audio/mpeg;base64,bXAz')
    assert.equal(await narrate('Posso escrever?'), null)
    delete process.env.ELEVENLABS_VOICE_ID
    assert.equal(await narrate('Posso escrever?'), null)
    assert.equal(calls, 2)
  } finally {
    process.env = saved
    globalThis.fetch = originalFetch
  }
})

test('Falhas de revisão distinguem saldo, limite e chave sem expor dados do serviço', async () => {
  const { complete, revisionError } = await import('../src/lib/thaveusProviders')
  const saved = process.env
  const originalFetch = globalThis.fetch
  try {
    process.env = { ...saved, OPENAI_API_KEY: 'test', GEMINI_API_KEY: 'test' }
    for (const [engine, status, code, expected] of [
      ['openai', 429, 'credit_balance_exhausted', /Saldo ou cota/],
      ['openai', 429, 'rate_limit_exceeded', /limite de uso/],
      ['gemini', 402, 'RESOURCE_EXHAUSTED', /cobrança do projeto/],
      ['gemini', 429, 'RESOURCE_EXHAUSTED', /Gemini atingiu/],
      ['gemini', 400, 'API_KEY_INVALID', /recusou a chave/],
    ] as const) {
      globalThis.fetch = async () =>
        Response.json({ error: { message: 'privado', code, details: [{ reason: code }] } }, { status })
      await assert.rejects(complete(engine, 'teste', 'teste'), (err) => {
        const message = revisionError(engine, err)
        assert.match(message, expected)
        assert.doesNotMatch(message, /privado/)
        return true
      })
    }
  } finally {
    process.env = saved
    globalThis.fetch = originalFetch
  }
})

test('Vertex usa o projeto do servidor, sem compartilhar chaves nem recorrer ao Gemini do AI Studio', async () => {
  const { GoogleAuth } = await import('google-auth-library')
  const { revise } = await import('../src/lib/thaveusServer')
  const { models, revisionError } = await import('../src/lib/thaveusProviders')
  const saved = process.env
  const originalFetch = globalThis.fetch
  const getToken = GoogleAuth.prototype.getAccessToken
  try {
    process.env = { ...saved, GEMINI_API_KEY: 'test', THAVEUS_VERTEX_PROJECT: '' }
    delete process.env.THAVEUS_VERTEX_MODEL
    assert.equal(models().find((o) => o.id === 'vertex')?.enabled, false)
    process.env.THAVEUS_VERTEX_PROJECT = 'wiki-test-123'
    GoogleAuth.prototype.getAccessToken = async () => 'test-token'
    let calls = 0
    globalThis.fetch = async (url, init) => {
      calls++
      assert.equal(
        String(url),
        'https://aiplatform.googleapis.com/v1/projects/wiki-test-123/locations/global/publishers/google/models/gemini-3.1-flash-lite:generateContent',
      )
      const headers = new Headers(init?.headers)
      assert.equal(headers.get('authorization'), 'Bearer test-token')
      assert.equal(headers.get('x-goog-user-project'), 'wiki-test-123')
      assert(!headers.has('x-goog-api-key'))
      const body = JSON.parse(String(init?.body))
      const payload = JSON.parse(body.contents[0].parts[0].text)
      if (calls === 2) {
        assert.deepEqual(payload.textos, [original])
        assert(payload.fontes.includes(original))
        return Response.json({ candidates: [{ content: { parts: [{ text: '{"edits":[]}' }] } }] })
      }
      assert.equal(payload.original, original)
      const text = JSON.stringify({ title: 'A chave', story: original, reply: 'Confere?', records: [] })
      return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
    }
    assert.equal((await revise(input, entries, 'vertex')).reply, 'Confere?')
    GoogleAuth.prototype.getAccessToken = async () => null
    await assert.rejects(revise(input, entries, 'vertex'), (e) =>
      revisionError('vertex', e).includes('Autentique'),
    )
    assert.equal(calls, 2)
  } finally {
    process.env = saved
    globalThis.fetch = originalFetch
    GoogleAuth.prototype.getAccessToken = getToken
  }
})

test('Vocabulário inclui só nomes e campanhas, sem repetir nomes ou enviar outros campos', async () => {
  const { speechVocabulary } = await import('../src/lib/thaveusVocabulary')
  const place: Entry = { ...gizmo, name: 'Abrigo de Solária', type: 'place' }
  const words = speechVocabulary(
    [gizmo, idris, place, place, { ...place, name: '<invalid>' }],
    [{ name: 'Os Improváveis de Solária' }],
  )
  assert(words.includes('Improváveis de Solária'))
  assert(words.includes('Os Improváveis de Solária'))
  assert(words.includes('Idris Rucandel'))
  assert.equal(words.filter((n) => n === place.name).length, 1)
  assert(!words.includes('<invalid>'))
  assert(!words.includes(gizmo.id))
})

test('ElevenLabs é padrão quando disponível e respeita a escolha de só texto', async () => {
  const { preferredVoice } = await import('../src/lib/thaveusReadings')
  const config = { elevenlabs: true, windows: true }
  assert.equal(preferredVoice(null, config), 'elevenlabs')
  assert.equal(preferredVoice('off', config), 'off')
  assert.equal(preferredVoice('device', config), 'device')
  assert.equal(preferredVoice('elevenlabs', { ...config, elevenlabs: false }), 'off')
})

test('Repetir leitura não solicita nova síntese, inclusive em falhas parciais', async () => {
  const { passages, readPassages } = await import('../src/lib/thaveusReadings')
  const cache = new Map<string, string>()
  const text = 'a'.repeat(2999) + '🌙 o fim'
  const parts = passages(text)
  assert.equal(parts.length, 2)
  assert.equal(parts.join(''), text)
  let calls = 0
  const generate = async (s: string) => {
    calls++
    if (calls === 2) throw Error('indisponível')
    return 'audio-' + s
  }
  await assert.rejects(readPassages(text, cache, generate))
  const clips = await readPassages(text, cache, generate)
  assert.equal(calls, 3)
  assert.deepEqual(await readPassages(text, cache, generate), clips)
  assert.equal(calls, 3)
  await readPassages('Outra frase', cache, generate)
  assert.equal(calls, 4)
})

test('Verbete de item mantém o foco mesmo quando há personagens e outras fichas no texto', () => {
  const focus = { type: 'item', name: 'Escudo de Elon', action: 'create' } as const
  const first = localRevision({ ...input, focus }, entries)
  assert.equal(first.draft.title, focus.name)
  assert.deepEqual(first.draft.records, [])
  const next = localRevision(
    { ...input, focus, draft: first.draft, instruction: 'Troque cobre por prata.' },
    entries,
  )
  assert.match(next.draft.story, /chave de prata/)
  assert.deepEqual(next.draft.records, [])
})
test('Acréscimo a uma ficha mantém apenas o texto fornecido', () => {
  const focus = { type: idris.type, name: idris.name, action: 'append' } as const
  const first = localRevision({ ...input, focus }, entries)
  assert.equal(first.draft.story, original)
  assert.deepEqual(first.draft.records, [])
})

test('Ficha individual aceita texto e resposta sem lista de fichas, sem importar sugestões extras', async () => {
  const { parseEntryResponse } = await import('../src/lib/thaveusServer')
  const entry = { story: 'Um alto elfo.', reply: 'O que mais devo registrar?' }
  const expected = { reply: entry.reply, draft: { title: 'Caaelyn', story: entry.story, records: [] } }
  assert.deepEqual(parseEntryResponse(entry, 'Caaelyn'), expected)
  assert.deepEqual(parseEntryResponse({ ...entry, records: [idris] }, 'Caaelyn'), expected)
  assert.throws(() => parseEntryResponse({ ...entry, story: '' }, 'Caaelyn'))
  assert.throws(() => parseEntryResponse({ ...entry, story: 'a'.repeat(4001) }, 'Caaelyn'))
  assert.throws(() => parseEntryResponse({ ...entry, reply: null }, 'Caaelyn'))
})

test('A grafia do personagem só tem prioridade dentro da ficha e respeita homônimos', async () => {
  const { restoreFocus } = await import('../src/lib/thaveusVocabulary')
  const text = 'Kaelin, kaelin e Kaelina.'
  assert.equal(restoreFocus(text, 'Caaelyn', []), 'Caaelyn, Caaelyn e Kaelina.')
  assert.equal(restoreFocus(text, '', []), text)
  assert.equal(restoreFocus(text, 'Idris', []), text)
  assert.equal(restoreFocus(text, 'Caaelyn', ['Kaelin Rucandel']), text)
  assert.equal(restoreFocus('Caaelyn e Idris.', 'Caaelyn', []), 'Caaelyn e Idris.')
})

test('Lugares e personagens seguem o índice público, sem completar sobrenomes', async () => {
  const { restoreWikiNames } = await import('../src/lib/thaveusVocabulary')
  const names: Entry[] = [...entries, { ...idris, type: 'place', name: 'Kandar' }]
  const result = restoreWikiNames('Ydris viu Gismo em Candar, depois seguiu para Pengrun.', names)
  assert.equal(result.text, 'Idris viu Gizmo em Kandar, depois seguiu para Pengram.')
  assert.equal(result.corrections.length, 4)
  assert.equal(restoreWikiNames('Pemgruno, pengrun e Pengram!', []).text, 'Pengram, Pengram e Pengram!')
  assert.equal(restoreWikiNames('Caaelyn e Idris.', names, 'Caaelyn').text, 'Caaelyn e Idris.')
})
test('Não troca grafias ambíguas, nomes existentes, a ficha ativa ou palavras comuns', async () => {
  const { restoreWikiNames } = await import('../src/lib/thaveusVocabulary')
  const names = [...entries, { ...gizmo, name: 'Gysmo' }, { ...idris, name: 'Pengrun' }]
  const text = 'Gismo, Gizmo, Pengrun, Ydris e ydris.'
  assert.deepEqual(restoreWikiNames(text, names, 'Ydris'), { text, corrections: [] })
  assert.equal(restoreWikiNames('ydris e Gismo.', []).text, 'ydris e Gismo.')
  assert.equal(restoreWikiNames('Gismo', entries).text, 'Gizmo')
  assert.equal(restoreWikiNames('Gismo', []).text, 'Gismo')
})

test('Sugere o destino sem forçar uma escolha entre dois personagens de mesmo nome', async () => {
  const { suggestSubject } = await import('../src/lib/thaveusIntent')
  assert.equal(suggestSubject('O Idris ganhou uma cicatriz.', entries)?.entry?.name, idris.name)
  assert.equal(suggestSubject('Na última sessão o Idris ganhou uma cicatriz.', entries)?.type, 'session')
  assert.equal(suggestSubject('Uma bússola chamada Rosa Azul. Aponta para casa.', entries)?.name, 'Rosa Azul')
  assert.equal(
    suggestSubject('Idris ganhou uma cicatriz.', [...entries, { ...idris, name: 'Idris Silva' }])?.entry,
    undefined,
  )
})
test('Links usam só referências permitidas e não alteram links já escritos ou nomes ambíguos', async () => {
  const { linkMentions } = await import('../src/lib/thaveusLinks')
  const all = () => true
  assert.equal(
    linkMentions('Idris e Gizmo viram Idris.', entries, all),
    '[Idris](/characters/idris-rucandel) e [Gizmo](/characters/gizmo) viram Idris.',
  )
  assert.equal(
    linkMentions('Idris', entries, () => false),
    'Idris',
  )
  assert.equal(
    linkMentions('Idris e Gizmotron', [...entries, { ...idris, name: 'Idris Silva' }], all),
    'Idris e Gizmotron',
  )
  assert.equal(linkMentions('[Gizmo](/characters/gizmo)', entries, all), '[Gizmo](/characters/gizmo)')
})

test('Uma palavra genérica não seleciona um item nomeado', async () => {
  const { mentionedEntries } = await import('../src/lib/thaveusServer')
  const artifact: Entry = {
    ...idris,
    type: 'item',
    name: 'Bússola das Marés (teste)',
    slug: 'bussola-das-mares-teste',
  }
  const pool = [...entries, artifact]
  assert.deepEqual(mentionedEntries('O Idris levou uma bússola para Gizmo.', pool), entries)
  assert.deepEqual(mentionedEntries('Bússola das Marés (teste)', pool), [artifact])
  assert.deepEqual(mentionedEntries('Idris', [idris, { ...idris, name: 'Idris Silva' }]), [])
})

test('Língua de Fogo mantém regras na revisão, publicação e seção de jogo', async () => {
  const { parseEntryResponse } = await import('../src/lib/thaveusServer')
  const { ruleSections, ruleRows, missingDice, isGameSection } = await import('../src/lib/gameRules')
  const { reviseSchema } = await import('../src/lib/thaveus')
  const rules = 'Dano base | 1d8\nDano de fogo | 2d6 por acerto\nLuz | 40 pés + 40 pés'
  const { draft } = parseEntryResponse(
    { story: 'A lâmina de Idris se cobre de chamas.', reply: 'Aqui está.', rules },
    'Língua de Fogo',
  )
  const row = {
    type: 'item',
    name: 'Língua de Fogo',
    action: 'create',
    id: null,
    revision: null,
    note: draft.story,
    rules: draft.rules,
  }
  const revision = reviseSchema.parse({ ...input, draft })
  assert.equal(revision.draft?.rules, rules)
  const result = publishSchema.parse({ ...draft, chapter: null, approved: true, records: [row] })
  const blocks = ruleSections(result.records[0].rules)
  assert.equal(blocks.length, 1)
  assert.equal(isGameSection(blocks[0]), true)
  assert.equal(ruleRows(blocks[0].content)[1].value, '2d6 por acerto')
  assert.deepEqual(missingDice('1D8 mais 2d6', rules), [])
  assert.deepEqual(missingDice('1D8 mais 2d6', 'Dano | 1d8'), ['2d6'])
  assert.deepEqual(ruleSections('  '), [])
  assert.ok(isGameSection(ruleSections(rules, 'Descoberta')[0]))
  assert.ok(!isGameSection({ title: 'Origem', content: 'Idris' }))
  assert.ok(!publishSchema.safeParse({ ...result, records: [{ ...row, rules: 'A'.repeat(4001) }] }).success)
})

test('Avisa sobre medidas por extenso e fontes inventadas', async () => {
  const { ruleWarnings } = await import('../src/lib/gameRules')
  assert.equal(ruleWarnings('Uma espada', 'Crônicas militares descrevem luz por quarenta pés.').length, 2)
  assert.deepEqual(
    ruleWarnings('1d8 e 2d6 de fogo por acerto', 'A lâmina se acende.', 'Base | 1d8\nFogo | 2d6 por acerto'),
    [],
  )
})

test('A revisão aceita imagens literárias e preserva os parágrafos sem expor citações', async () => {
  const { readEvidence } = await import('../src/lib/thaveusEvidence')
  const value = {
    title: 'Lâmina',
    rules: 'Dano | 1d8',
    reply: 'Pronto para conferir.',
    paragraphs: [
      { quotes: ['chamas cobrem a lâmina'], text: 'As chamas correm pelo gume.' },
      { quotes: ['Gideon deu a espada'], text: 'A espada foi um presente de Gideon.' },
    ],
  }
  const checked = readEvidence(JSON.stringify(value), ['Chamas cobrem   a lâmina.', 'Gideon deu a espada.'])
  assert.equal(checked?.story, 'As chamas correm pelo gume.\n\nA espada foi um presente de Gideon.')
  assert.equal(checked?.rules, value.rules)
  assert.ok(checked && !('paragraphs' in checked))
})

test('Rejeita trechos que só existem na sugestão do modelo ou não têm prova', async () => {
  const { readEvidence } = await import('../src/lib/thaveusEvidence')
  for (const quotes of [[], [''], ['aço'], ['espada', 'forjada em prata'], ['espada de fogo']]) {
    const value = {
      title: 'Espada',
      rules: '',
      reply: 'Rascunho',
      paragraphs: [{ quotes, text: 'Uma espada de aço.' }],
    }
    assert.equal(readEvidence(JSON.stringify(value), ['espada', 'de fogo']), null)
  }
})

test('Avisa quando o modelo perde a conversão aproximada de alcance', async () => {
  const { ruleWarnings } = await import('../src/lib/gameRules')
  const relato = '40 pés (~12 m)'
  assert.equal(ruleWarnings(relato, 'Há luz.', 'Raio | 40 pés').length, 1)
  assert.deepEqual(ruleWarnings(relato, 'Há luz.', 'Raio | 40 pés (cerca de 12 metros)'), [])
})

test('Palavra de ativação não implica outra para apagar', async () => {
  const { ruleWarnings } = await import('../src/lib/gameRules')
  const source = 'Ative por comando verbal. Uma ação para apagar.'
  assert.equal(ruleWarnings(source, 'Apaga com um novo comando.').length, 1)
  assert.deepEqual(ruleWarnings(source, 'A lâmina se acende ao comando do portador.'), [])
})

test('Preserva linhas de regras fornecidas pelo autor sem perder o dano base', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const source = '2d6 por acerto.\n• Dano extra: Soma 2d6 enquanto acesa.\n• Iluminação: 40 pés (~12 m).'
  const rules = preserveRuleLines(source, 'Dano base | 1d8\nDano adicional | 2d6\nLuz | 12 m')
  assert.equal(
    rules,
    'Dano base | 1d8\nDano extra | Soma 2d6 enquanto acesa a cada acerto.\nIluminação | 40 pés (~12 m).',
  )
})

test('Alerta para a repetição de um cargo em um possível recomeço de fala', async () => {
  const { ruleWarnings } = await import('../src/lib/gameRules')
  const story = 'O comandante Amir e o comandante Nilo portaram o objeto.'
  assert.equal(ruleWarnings('O comandante Amir, comandante Nilo... É a ordem.', story).length, 1)
  assert.deepEqual(ruleWarnings(story, story), [])
})

test('Mantém a origem passada e a relação vigente em campos distintos', async () => {
  const { applyMeaningEdits } = await import('../src/lib/thaveusMeaning')
  const texts = ['Ouviu o sino. A torre desmorona em som.', 'Fundou o coro e o dirigiu.']
  const source = ['Ouviu o sino. A torre ressoa.', 'Fundou o coro e o dirige.']
  assert.deepEqual(
    applyMeaningEdits(texts, source, {
      edits: [
        { index: 0, before: 'desmorona em som', after: 'ressoa', quote: 'A torre ressoa' },
        { index: 1, before: 'dirigiu', after: 'dirige', quote: 'o dirige' },
      ],
    }),
    source,
  )
  assert.deepEqual(applyMeaningEdits(['Deixou o cargo.'], ['Deixou o cargo.'], { edits: [] }), [
    'Deixou o cargo.',
  ])
})
test('Recusa correção ambígua, sobreposta ou sem citação real', async () => {
  const { applyMeaningEdits } = await import('../src/lib/thaveusMeaning')
  const change = { index: 0, before: 'era', after: 'é', quote: 'dirige' }
  for (const edits of [
    [change, change],
    [{ ...change, quote: 'inventada' }],
    [{ ...change, index: 2 }],
    [{ ...change, before: 'a' }],
  ]) {
    assert.equal(applyMeaningEdits(['Ana era diretora'], ['Ana dirige'], { edits }), null)
  }
})

test('Uma retomada de fala não confirma dois titulares no plural', async () => {
  const { ruleWarnings } = await import('../src/lib/gameRules')
  const source = 'A regente Maia, regente Lia... É o conselho.'
  assert.equal(ruleWarnings(source, 'As regentes Maia e Lia presidem.').length, 1)
  assert.deepEqual(ruleWarnings(source, 'Maia preside.'), [])
})

test('Corrige alertas também nas notas e confere suposições novas da própria revisão', async () => {
  const { reviewNarratives } = await import('../src/lib/thaveusMeaning')
  let calls = 0
  const result = await reviewNarratives(
    ['O sino toca.', 'Um sino de bronze'],
    ['Um sino toca.'],
    false,
    false,
    async (payload) => {
      const { avisos, textos } = JSON.parse(payload)
      assert.equal(avisos[0].index, 1)
      assert.match(avisos[0].issues[0], calls ? /ferro/ : /bronze/)
      calls++
      return JSON.stringify({
        edits: [
          {
            index: 1,
            before: textos[1],
            after: calls === 1 ? 'Um sino de ferro' : 'Um sino',
            quote: 'Um sino',
          },
        ],
      })
    },
  )
  assert.deepEqual(result, ['O sino toca.', 'Um sino'])
  assert.equal(calls, 2)
})

test('Não entrega uma invenção sinalizada nem apaga material confirmado', async () => {
  const { reviewNarratives } = await import('../src/lib/thaveusMeaning')
  const text = ['Um portal de metal']
  let calls = 0
  const unchanged = async () => {
    calls++
    return '{"edits":[]}'
  }
  assert.deepEqual(await reviewNarratives(text, text, true, false, unchanged), text)
  assert.equal(calls, 0)
  assert.equal(await reviewNarratives(text, ['Um portal'], true, true, unchanged), null)
  assert.equal(calls, 2)
})

test('Distingue expressão poética de uma consequência que o autor não declarou', async () => {
  const { factualWarnings } = await import('../src/lib/gameRules')
  for (const [source, poetic, invented] of [
    ['Há luz no salão.', 'A luz banha o salão.', 'Uma luz ofuscante banha o salão.'],
    ['O sino soa.', 'A voz do sino se espalha.', 'O sino produz um som ensurdecedor.'],
    ['O perfume se espalha.', 'O perfume paira no ar.', 'O perfume é paralisante.'],
    ['A luz não ofusca.', 'A luz não ofusca.', 'A luz ofusca.'],
  ]) {
    assert.deepEqual(factualWarnings(source, poetic), [])
    assert.match(factualWarnings(source, invented)[0], /Efeito sem confirmação/)
    assert.deepEqual(factualWarnings(invented, invented), [])
  }
})

test('Revê consequência sugerida até em uma nota de sessão e preserva o efeito declarado', async () => {
  const { reviewNarratives } = await import('../src/lib/thaveusMeaning')
  const result = await reviewNarratives(
    ['A onda paralisa.', 'O canto é hipnotizante.'],
    ['A onda paralisa. O canto ecoa.'],
    false,
    false,
    async (payload) => {
      const { avisos } = JSON.parse(payload)
      assert.deepEqual(
        avisos.map((a: { index: number }) => a.index),
        [1],
      )
      return JSON.stringify({
        edits: [{ index: 1, before: 'é hipnotizante', after: 'ecoa', quote: 'O canto ecoa' }],
      })
    },
  )
  assert.deepEqual(result, ['A onda paralisa.', 'O canto ecoa.'])
})

test('Apenas o redator recebe as amostras e a revisão preserva os parágrafos', async () => {
  const { revise } = await import('../src/lib/thaveusServer')
  const { chronicleVoice } = await import('../src/lib/thaveusPersona')
  const saved = process.env
  const originalFetch = globalThis.fetch
  const first = 'O sino ecoa no vale.'
  const last = 'Lia toca o sino que herdou de Ana.'
  const original = first + ' ' + last
  const common = { title: 'Sino', reply: 'Aqui está o rascunho.', rules: '' }
  let calls = 0
  try {
    process.env = { ...saved, GEMINI_API_KEY: 'google-test' }
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      calls++
      assert.equal(body.systemInstruction.parts[0].text.includes(chronicleVoice), calls === 1)
      assert(!JSON.stringify(body.contents).includes('Ou assim pensaram os dois'))
      if (calls >= 2) assert(!body.systemInstruction.parts[0].text.includes('Ou assim pensaram os dois'))
      if (calls === 2) assert.equal(body.generationConfig.responseSchema.properties.paragraphs.type, 'ARRAY')
      const value =
        calls === 1
          ? { ...common, story: original }
          : calls === 2
            ? { ...common, paragraphs: [first, last].map((text) => ({ text, quotes: [text] })) }
            : { edits: [] }
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] })
    }
    const result = await revise(
      {
        original,
        focus: { name: 'Sino', type: 'item', action: 'create' },
        draft: null,
        instruction: '',
        history: [],
      },
      [],
      'gemini',
    )
    assert.equal(result.draft.story, first + '\n\n' + last)
    assert.equal(calls, 3)
  } finally {
    process.env = saved
    globalThis.fetch = originalFetch
  }
})
test('Revisa repetições na mesma frase e distingue frequência informada de frequência presumida', async () => {
  const { cadenceWarnings } = await import('../src/lib/thaveusMeaning')
  const { factualWarnings } = await import('../src/lib/gameRules')
  assert.equal(cadenceWarnings('Enquanto toca, o canto ecoa enquanto soa.').length, 1)
  assert.equal(cadenceWarnings('Quando ela canta, ele toca. Quando ele canta, ela toca.').length, 0)
  const embellished = 'Lia toca o sino com frequência.'
  assert.equal(factualWarnings('Lia toca o sino.', embellished).length, 1)
  assert.deepEqual(factualWarnings(embellished, embellished), [])
})
test('Mantém campos separados e sinaliza cronologia que a fonte não estabelece', async () => {
  const { preserveRuleLines, factualWarnings } = await import('../src/lib/gameRules')
  assert.equal(
    preserveRuleLines(
      '• Ativação: Palavra.\n• Duração: Um turno.',
      'Tipo | Anel, Ativação | Palavra, Duração | Um turno',
    ),
    'Tipo | Anel\nAtivação | Palavra.\nDuração | Um turno.',
  )
  assert.equal(
    factualWarnings('Ela ganhou um anel. Ela partiu.', 'Ela ganhou um anel antes de partir.').length,
    1,
  )
})
test('Não duplica regras recebidas sem espaços depois dos pontos', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const result = preserveRuleLines(
    '• Dano extra: 2d6 de frio.\n• Duração: Um turno.',
    'Tipo | Arco.Dano de frio | 2d6 extra.Duração | Um turno.',
  )
  assert.equal(result, 'Tipo | Arco\nDano extra | 2d6 de frio.\nDuração | Um turno.')
})
test('O estilo do escriba não fornece fatos nem citações de apoio', async () => {
  const { rhythmGuide, borrowedStyle } = await import('../src/lib/thaveusStyle')
  const { readEvidence } = await import('../src/lib/thaveusEvidence')
  const { reviewNarratives } = await import('../src/lib/thaveusMeaning')
  const original = 'Uma porta se abriu.'
  const copied = 'Algumas, contudo, foram um pouco além.'
  assert.ok(rhythmGuide.includes(copied))
  assert.doesNotMatch(rhythmGuide, /Gizmo|Idris|Solaria|cripta|quartel|got[a]|paladino|chá|Cruzados/i)
  assert.equal(borrowedStyle(original, copied), true)
  assert.equal(borrowedStyle(copied, copied), false)
  assert.equal(borrowedStyle(original, 'Um [som]...'), true)
  assert.equal(borrowedStyle(original, '[[Torre]]'), false)
  assert.equal(
    readEvidence(
      JSON.stringify({
        paragraphs: [{ text: copied, quotes: [copied] }],
        rules: '',
        title: 'Porta',
        reply: 'Pronto',
      }),
      [original],
    ),
    null,
  )
  assert.equal(await reviewNarratives([copied], [original], false, false, async () => '{"edits":[]}'), null)
})
