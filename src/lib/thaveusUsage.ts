export const stages = {
  archive: 'Arquivista · conferindo fatos e regras',
  write: 'Thaveus · escrevendo a história',
  review: 'Revisor · comparando o texto com o relato',
  edit: 'Editor Literário · afinando o ritmo da narrativa',
  verify: 'Verificação factual · conferindo a versão final',
  repair: 'Revisor · resolvendo divergências',
} as const
export type Stage = keyof typeof stages
export type Usage = {
  stage: Stage
  model: string
  input: number
  output: number
  thinking: number
  cached: number
  ms: number
  usd: number | null
}
export type Progress = { stage: Stage; usage?: Usage }
export type Notify = (event: Progress) => void
export function measure(stage: Stage, model: string, ms: number, counts?: Record<string, number>): Usage {
  const input = counts?.promptTokenCount ?? 0
  const cached = Math.min(input, counts?.cachedContentTokenCount ?? 0)
  const output = counts?.candidatesTokenCount ?? 0
  const thinking = counts?.thoughtsTokenCount ?? 0
  // Standard global text rates in USD per million tokens. Exclude discounts and taxes.
  const rates =
    model === 'gemini-3.1-pro-preview'
      ? input > 200000
        ? [4, 24]
        : [2, 12]
      : model === 'gemini-3.1-flash-lite'
        ? [0.25, 1.5]
        : null
  const usd =
    rates && input > 0 ? ((input - 0.9 * cached) * rates[0] + (output + thinking) * rates[1]) / 1000000 : null
  return { stage, model, input, output, thinking, cached, ms, usd }
}
