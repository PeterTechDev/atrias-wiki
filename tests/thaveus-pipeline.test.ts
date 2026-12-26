import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { orchestrate } from '../src/lib/thaveusPipeline'
import { measure } from '../src/lib/thaveusUsage'

const input = { original: 'Ao meio-dia, o sino tocou.', instruction: '', history: [], draft: null }
const archive = {
  title: 'O sino', answer: '', doubt: '', rules: [], records: [],
  facts: [{ fact: 'O sino tocou ao meio-dia.', refs: [1] }],
}
const edit = { index: 0, before: 'sino de prata', after: 'sino', refs: [1] }
test('A escrita recebe fatos isolados. O Revisor remove só o material inventado.', async () => {
  const calls: string[] = []
  const result = await orchestrate(input, [], [], undefined, async (stage, _, data) => {
    calls.push(stage)
    if (stage === 'review') return { edits: [], rules: [], doubt: '' }
    if (stage === 'archive') return archive
    if (stage === 'write') {
      assert.equal('trechos' in data || 'rules' in data, false)
      return { paragraphs: ['O sino tocou ao meio-dia.'] }
    }
    if (stage === 'edit') {
      assert.deepEqual(Reflect.get(data, 'prosa'), ['O sino tocou ao meio-dia.'])
      return { paragraphs: ['Ao meio-dia, o sino de prata tocou.'] }
    }
    assert.equal(stage, 'verify')
    assert.ok(!('fatosParaConferir' in data || 'duvidaPendente' in data))
    assert.deepEqual(Reflect.get(data, 'trechos'), [{ id: 1, text: input.original }])
    assert.deepEqual(Reflect.get(data, 'textos'), ['Ao meio-dia, o sino de prata tocou.'])
    return { edits: [edit], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.story, input.original)
  assert.deepEqual(calls, ['archive', 'write', 'review', 'edit', 'verify'])
})
test('Recusa uma referência inexistente antes de escrever', async () => {
  await assert.rejects(orchestrate(input, [], [], undefined, async () =>
    ({ ...archive, facts: [{ fact: 'Outra coisa.', refs: [2] }] })), /ligar os fatos/)
})
test('Emenda ausente no texto permite só uma nova tentativa', async () => {
  let attempts = 0
  await assert.rejects(orchestrate(input, [], [], undefined, async (stage) => {
    if (stage === 'archive') return archive
    if (stage === 'write' || stage === 'edit') return { paragraphs: [input.original] }
    attempts++
    return { edits: [edit], rules: [], doubt: '' }
  }), /validar a narrativa/)
  assert.equal(attempts, 2)
})
test('Estimativa considera cache e raciocínio e sinaliza contagem desconhecida', () => {
  assert.equal(measure('write', 'gemini-3.1-pro-preview', 1, {
    promptTokenCount: 1000, cachedContentTokenCount: 100, thoughtsTokenCount: 10, candidatesTokenCount: 90,
  }).usd, 0.00302)
  assert.equal(measure('review', 'gemini-3.1-pro-preview', 1).usd, null)
})

test('O Editor altera só a prosa e não escolhe regras, título ou resposta', async () => {
  const result = await orchestrate(input, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return { ...archive, doubt: 'Quem tocou o sino?' }
    if (stage === 'review') return { edits: [], rules: [], doubt: '' }
    if (stage === 'write') return { paragraphs: ['O sino tocou ao meio-dia.'] }
    if (stage === 'edit') return {
      paragraphs: [input.original], title: 'Outro', rules: 'Dano | 99', doubt: 'Mudou',
    }
    assert.deepEqual(Reflect.get(data, 'textos'), [input.original])
    return { edits: [], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.title, archive.title)
  assert.equal(result.entry?.reply, 'Quem tocou o sino?')
  assert.equal(result.entry?.story, input.original)
  assert.ok(!result.entry?.rules)
})
test('Edição vazia preserva o texto do escriba e passa pelo Revisor', async () => {
  let reviewed = false
  const result = await orchestrate(input, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return archive
    if (stage === 'write') return { paragraphs: [input.original] }
    if (stage === 'edit') return { paragraphs: [' '] }
    reviewed = true
    assert.deepEqual(Reflect.get(data, 'textos'), [input.original])
    return { edits: [], rules: [], doubt: '' }
  })
  assert.ok(reviewed)
  assert.equal(result.entry?.story, input.original)
})

test('Rótulos de efeitos não duplicam propriedades nem apagam o dano base', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const result = preserveRuleLines(
    '• Luz: Azul por 3 metros.\n• Dano adicional: 1d4 de frio por acerto.',
    'Dano base | 1d6\nEfeito (Iluminação) | 3 metros\nEfeito (Dano) | +1d4 por acerto',
  )
  assert.equal(result, 'Dano base | 1d6\nLuz | Azul por 3 metros.\nDano adicional | 1d4 de frio por acerto.')
})

test('Compara o dano sob um título genérico e conserva efeitos de outro tipo', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const result = preserveRuleLines(
    '• Luz: Fraca.\n• Dano extra: Soma 3d4 de dano de frio a cada acerto.',
    'Efeito Adicional | 3d4 de dano de frio extra a cada acerto\nEfeito | 3d4 de dano de ácido extra a cada acerto',
  )
  assert.equal(result.match(/frio/g)?.length, 1)
  assert.match(result, /ácido/)
})

test('Compara o conteúdo de efeitos genéricos preservando condições distintas', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const result = preserveRuleLines(
    '• Luz: Produz luz azul em um raio de 9 metros.\n• Duração: Até o amanhecer.',
    'Efeito contínuo | Luz azul em 9 metros\nEfeito contínuo | Luz azul em 5 metros se chover',
  )
  assert.equal(result.match(/9 metros/g)?.length, 1)
  assert.match(result, /5 metros se chover/)
})

test('A pergunta falada deixa a análise interna de fora e mantém a dúvida concreta', async () => {
  const result = await orchestrate(input, [], [], undefined, async (stage) => {
    if (stage === 'archive') return { ...archive, doubt: 'O trecho 1 é ambíguo.' }
    if (stage === 'write' || stage === 'edit') return { paragraphs: [input.original] }
    return { edits: [], rules: [], doubt: 'No trecho 1 há ambiguidade. Me conta, quem tocou o sino? Onde?' }
  })
  assert.equal(result.entry?.reply, 'Me conta, quem tocou o sino?')
})
test('Uma ponte sem fonte entre um fenômeno e um personagem exige revisão', async () => {
  const focus = { name: 'O sino', type: 'item', action: 'create' } as const
  const result = await orchestrate({ ...input, focus }, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return archive
    if (stage === 'write') return { paragraphs: ['Sob essa mesma névoa, o sino tocou.'] }
    if (stage === 'edit') return { paragraphs: Reflect.get(data, 'prosa') }
    if (stage === 'verify') return { edits: [], rules: [], doubt: '' }
    assert.match(JSON.stringify(Reflect.get(data, 'avisos')), /cenário/)
    return { edits: [{ ...edit, before: 'Sob essa mesma névoa', after: 'Ao meio-dia' }], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.story, input.original)
})

test('Vínculo atual não vira passado nem iluminação contínua vira efeito súbito', async () => {
  const { factualWarnings } = await import('../src/lib/gameRules')
  const source = 'A torre é guardada pela maga Lua. As janelas emitem luz.'
  assert.equal(factualWarnings(source, 'A torre foi guardada pela maga Lua. Um clarão.').length, 2)
  assert.deepEqual(factualWarnings(source, 'A torre foi guardada pela maga Sol.'), [])
  assert.deepEqual(factualWarnings('Um clarão.', 'Um clarão.'), [])
})

test('O Editor recebe a reputação recuperada pelo Revisor', async () => {
  const original = 'Ao meio-dia, o sino tocou. É célebre pelo som grave.'
  const result = await orchestrate({ ...input, original }, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return {
      ...archive, facts: [...archive.facts, { fact: 'O sino é célebre pelo som grave.', refs: [2] }],
    }
    if (stage === 'write') return { paragraphs: [input.original] }
    if (stage === 'edit') {
      const paragraphs = Reflect.get(data, 'prosa')
      assert.match(paragraphs[0], /célebre/)
      return { paragraphs }
    }
    if (stage === 'verify') {
      assert.equal('fatosParaConferir' in data, false)
      return { edits: [], rules: [], doubt: '' }
    }
    assert.match(JSON.stringify(Reflect.get(data, 'conferirNaProsa')), /reputação/)
    return { edits: [{ index: 0, before: 'o sino tocou', after: 'tocou o sino célebre pelo som grave', refs: [1, 2] }], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.story, 'Ao meio-dia, tocou o sino célebre pelo som grave.')
})

test('Não presume que o mesmo procedimento encerre um efeito, nem duplica seus custos', async () => {
  const { preserveRuleLines, narrativeWarnings } = await import('../src/lib/gameRules')
  const original = '• Ativação: Um assobio.\n• Duração: Até fechar a caixa.'
  assert.ok(narrativeWarnings(original, 'Outro comando para encerrar.').length)
  assert.equal(preserveRuleLines(original, 'Custo de ativação | Um assobio\nCondição de desativação | Fechar a caixa'),
    'Ativação | Um assobio.\nDuração | Até fechar a caixa.')
})
test('A notoriedade de uma obra não se transfere para a pessoa que a usa', async () => {
  const focus = { name: 'O sino', type: 'item', action: 'create' } as const
  const original = 'O sino é conhecido por ser tocado pela maga Lua.'
  const result = await orchestrate({ ...input, original, focus }, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return { ...archive, facts: [{ fact: original, refs: [1] }] }
    if (stage === 'write') return { paragraphs: ['Lua é famosa por tocar o sino.'] }
    if (stage === 'edit') return { paragraphs: Reflect.get(data, 'prosa') }
    if (stage === 'verify') return { edits: [], rules: [], doubt: '' }
    assert.match(JSON.stringify(Reflect.get(data, 'avisos')), /notoriedade/)
    return { edits: [{ ...edit, before: 'Lua é famosa por tocar o sino.', after: original }], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.story, original)
})

test('Prefere a alternativa fluida só quando as evidências e a verificação factual permitem', async () => {
  for (const danger of [false, true]) {
    const focus = { name: 'Sino', type: 'item', action: 'create' } as const
    const original = 'O sino tocou. Era meio-dia.'
    const plain = 'O sino é um instrumento. O sino tocou ao meio-dia.'
    const other = 'Ao meio-dia, o sino tocou' + (danger ? ' com um som ensurdecedor.' : '.')
    const result = await orchestrate({ ...input, original, focus }, [], [], undefined, async (stage) => {
      if (stage === 'archive') return { ...archive, facts: [{ fact: 'O sino tocou.', refs: [1] }, { fact: 'Era meio-dia.', refs: [2] }] }
      if (stage === 'write') return { paragraphs: [plain] }
      if (stage === 'edit') return {
        paragraphs: [plain], evidencias: ['sino tocou', 'meio-dia'],
        alternativa: { paragraphs: [other], evidencias: ['sino tocou', 'meio-dia'] },
      }
      return { edits: [], rules: [], doubt: '' }
    })
    assert.equal(result.entry?.story, danger ? plain : other)
  }
})

test('Uma propriedade perceptível omitida na prosa aciona a conferência final', async () => {
  const focus = { name: 'Sino', type: 'item', action: 'create' } as const
  const original = 'O sino tocou. Uma luz azul surgiu.'
  const rules = [{ label: 'Luz', value: 'Azul', refs: [2] }]
  const result = await orchestrate({ ...input, original, focus }, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return { ...archive, rules, facts: [{ fact: 'O sino tocou.', refs: [1] }] }
    if (stage === 'write' || stage === 'edit') return { paragraphs: ['O sino tocou.'] }
    if (stage === 'review') return { edits: [], rules, doubt: '' }
    assert.equal(stage, 'verify')
    assert.equal('lacunasLiterarias' in data, false)
    return { edits: [{ ...edit, before: 'O sino tocou.', after: original, refs: [1, 2] }], rules, doubt: '' }
  })
  assert.equal(result.entry?.story, original)
})

test('Reputação sem alcance declarado não vira mundial e rótulos compostos se agrupam', async () => {
  const { preserveRuleLines, factualWarnings } = await import('../src/lib/gameRules')
  assert.ok(factualWarnings('O conto é conhecido.', 'O conto ganhou o mundo.').length)
  const rules = preserveRuleLines('• Luz: Fraca.\n• Dano extra: 1d4.', 'Efeito contínuo (Iluminação) | Fraca\nEfeito contínuo (Dano extra) | 1d4')
  assert.equal(rules, 'Luz | Fraca.\nDano extra | 1d4.')
})

test('A criação recebe fatos e cadência. O Revisor confere condições e vínculo de uso.', async () => {
  const focus = { name: 'Flauta', type: 'item', action: 'create' } as const
  const original = 'A flauta é usada por Eva. Exige treino para produzir um acorde.'
  const story = 'A flauta acompanha Eva. Um sopro é o bastante para produzir um acorde.'
  const result = await orchestrate({ ...input, original, focus }, [], [], undefined, async (stage, system, data) => {
    if (stage === 'archive') return { ...archive, facts: [{ fact: original, refs: [1, 2] }] }
    if (stage === 'write' || stage === 'edit') {
      assert.equal('trechos' in data || 'restricoesDeJogo' in data, false)
      if (stage === 'write') assert.match(system, /Amostras de leitura/)
      return { paragraphs: [story] }
    }
    if (stage === 'verify') return { edits: [], rules: [], doubt: '' }
    const issues = JSON.stringify(Reflect.get(data, 'avisos'))
    assert.match(issues, /suficiência/)
    assert.match(issues, /companhia/)
    return { edits: [{ ...edit, before: story, after: original, refs: [1, 2] }], rules: [], doubt: '' }
  })
  assert.equal(result.entry?.story, original)
})
test('A edição que reintroduz a atribuição é descartada e a versão revisada é conferida', async () => {
  const focus = { name: 'Flauta', type: 'item', action: 'create' } as const
  const original = 'A flauta é azul. Foi recebida como presente pela mestra Eva.'
  const result = await orchestrate({ ...input, original, focus }, [], [], undefined, async (stage, _, data) => {
    if (stage === 'archive') return { ...archive, facts: [{ fact: 'A flauta é azul.', refs: [1] }] }
    if (stage === 'write') return { paragraphs: ['A flauta é azul.'] }
    if (stage === 'review') return { edits: [], rules: [], doubt: 'Quem ganhou esse presente dela?' }
    if (stage === 'edit') return { paragraphs: ['A flauta é azul. Foi um presente de Eva.'] }
    assert.equal(stage, 'verify')
    assert.deepEqual(Reflect.get(data, 'textos'), ['A flauta é azul.'])
    return { edits: [], rules: [], doubt: 'Eva deu ou recebeu a flauta?' }
  })
  assert.equal(result.entry?.story.trim(), 'A flauta é azul.')
  assert.equal(result.entry?.reply, 'Eva deu ou recebeu a flauta?')
})
test('Verificação final com referências inválidas impede a entrega', async () => {
  await assert.rejects(orchestrate(input, [], [], undefined, async (stage) => {
    if (stage === 'archive') return archive
    if (stage === 'review') return { edits: [], rules: [], doubt: '' }
    if (stage === 'verify') return { edits: [{ ...edit, refs: [99] }], rules: [], doubt: '' }
    return { paragraphs: [input.original] }
  }), /validar a narrativa/)
})
test('Condição no rótulo já presente no relato não duplica o efeito', async () => {
  const { preserveRuleLines } = await import('../src/lib/gameRules')
  const original = 'Enquanto ativa.\n• Luz: Azul por 5 metros.\n• Duração: Uma hora.'
  assert.equal(preserveRuleLines(original, 'Iluminação (Ativa) | Azul por 5 metros'), 'Luz | Azul por 5 metros.\nDuração | Uma hora.')
})
