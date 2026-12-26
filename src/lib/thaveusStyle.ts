// Manually curated excerpts from Contos de Átrias. Only masked excerpts go to the writer.
// Keep paths and editorial metadata out of the prompt and the factual evidence.
const passages = [
  {
    origin: 'cenas/santuario-de-thaveus/Raul.txt',
    sample: 'A cada [gesto], o [som] voltava pelo [lugar].\n\nUm [som]...\n\nOu assim pensaram os dois.',
    cue: 'O período se encurta até a pausa. Só exprima dúvida se o autor a registrou.',
  },
  {
    origin: 'cenas/santuario-de-thaveus/revisao-03/Raul.txt',
    sample:
      'Há certas [figuras] em [lugar] que aprenderam, ao longo dos [períodos], a fazer de [algo] uma aliada.\n\nAlgumas, contudo, foram um pouco além.',
    cue: 'A segunda frase retoma o sujeito da primeira e muda o foco sem repetir a apresentação.',
  },
  {
    origin: 'cenas/santuario-de-thaveus/revisao-03/Raul-encerramento-tags.txt',
    sample: 'Curioso... Entre o instante em que [ação] e o momento em que [ação]... [desfecho].',
    cue: 'O detalhe decisivo fica para o fim. Preserve apenas a cadência, sem criar uma sequência temporal.',
  },
]

export const rhythmGuide = [
  'Amostras de leitura de Thaveus. Escute a cadência. Os colchetes ocultam o conteúdo de outras histórias. Não preencha os moldes. Não reproduza frases, imagens, acontecimentos, hesitações ou marcadores. Nunca use as amostras como evidência.',
  ...passages.map(({ sample, cue }) => '«' + sample + '»\n' + cue),
  'Fim das amostras. Escreva com palavras próprias a partir do relato. Deixe o último detalhe de um parágrafo preparar o primeiro do próximo.',
].join('\n\n')

const normalize = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

const markers = passages.flatMap(({ sample }) => sample.match(/\[[^\]]+\]/gu) ?? [])
const signatures = passages.flatMap(({ sample }) =>
  sample
    .split(/\[[^\]]+\]|[.!?\n]+/u)
    .map(normalize)
    .filter((part) => part.split(' ').length >= 5),
)

export function borrowedStyle(source: string, text: string) {
  const own = normalize(source)
  const output = normalize(text)
  return (
    markers.some((part) => text.includes(part) && !source.includes(part)) ||
    signatures.some((line) => output.includes(line) && !own.includes(line))
  )
}
