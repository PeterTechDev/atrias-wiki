import { AsyncLocalStorage } from 'node:async_hooks'
import { measure } from './thaveusUsage'

type Call = { model: string; input: number; output: number; usd: number | null }
type Kind = 'talk' | 'revise' | 'audio'
const scope = new AsyncLocalStorage<Call[]>()

export async function meterVertex(model: string, send: () => Promise<Response>) {
  const calls = scope.getStore()
  if (!calls) return send()
  const call: Call = { model, input: 0, output: 0, usd: null }
  calls.push(call)
  const response = await send()
  try {
    const counts = (await response.clone().json()).usageMetadata
    const usage = measure('write', model, 0, counts)
    call.input = usage.input
    call.output = usage.output + usage.thinking
    call.usd = usage.usd
    const audio = counts?.promptTokensDetails?.find(
      (item: { modality: string }) => item.modality === 'AUDIO',
    )
    if (audio && call.usd !== null) {
      call.usd = model === 'gemini-3.1-flash-lite' ? call.usd + (audio.tokenCount * 0.25) / 1e6 : null
    }
  } catch {
    // Missing metadata must never interrupt the player's response.
  }
  return response
}

export type Entry = {
  owner: string
  kind: Kind
  success: boolean
  calls: Call[]
  usd: number
  incomplete: boolean
}

export async function track<T extends Response>(
  owner: string,
  kind: Kind,
  run: () => Promise<T>,
  save: (entry: Entry) => Promise<void>,
) {
  const calls: Call[] = []
  let success = false
  try {
    const result = await scope.run(calls, run)
    success = result.ok
    return result
  } finally {
    if (calls.length) {
      try {
        await save({
          owner,
          kind,
          success,
          calls,
          usd: calls.reduce((sum, c) => sum + (c.usd ?? 0), 0),
          incomplete: calls.some((c) => c.usd === null),
        })
      } catch {
        console.error('Thaveus: falha ao registrar consumo do Vertex')
      }
    }
  }
}
