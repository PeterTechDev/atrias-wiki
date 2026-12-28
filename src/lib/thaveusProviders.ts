import { getVercelOidcToken } from '@vercel/oidc'
import { meterVertex } from './thaveusMeter'
import { measure, type Stage, type Notify } from './thaveusUsage'
import { GoogleAuth } from 'google-auth-library'
import OpenAI from 'openai'
import { engines, engineNames, type Engine } from './thaveus'

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })
const projectId = () => process.env.THAVEUS_VERTEX_PROJECT?.trim() || ''

export function models() {
  const options = {
    openai: {
      model: process.env.THAVEUS_OPENAI_MODEL || 'gpt-4o-mini',
      enabled: !!process.env.OPENAI_API_KEY,
    },
    claude: {
      model: process.env.THAVEUS_CLAUDE_MODEL || 'claude-haiku-5-5',
      enabled: !!process.env.ANTHROPIC_API_KEY,
    },
    gemini: {
      model: process.env.THAVEUS_GEMINI_MODEL || 'gemini-3.1-flash-lite',
      enabled: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    },
    vertex: {
      model: process.env.THAVEUS_VERTEX_MODEL || 'gemini-3.1-flash-lite',
      enabled: /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId()),
    },
    local: { model: 'Comandos simples', enabled: true },
  }
  return engines.map((id) => ({ id, ...options[id] }))
}

export function hasNarrator() {
  return !!process.env.ELEVENLABS_API_KEY && !!process.env.ELEVENLABS_VOICE_ID
}

class ProviderError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super('Serviço indisponível')
  }
}

export function revisionError(engine: Engine, error: unknown) {
  const name = engineNames[engine]
  if (error instanceof OpenAI.APIError || error instanceof ProviderError) {
    const { status, code } = error
    if (
      engine === 'openai' &&
      (code === 'credit_balance_exhausted' ||
        code === 'insufficient_quota' ||
        (error instanceof OpenAI.APIError && error.type === 'insufficient_quota'))
    )
      return 'Saldo ou cota da API da OpenAI esgotado. Confira a cobrança da API ou escolha outro modelo.'
    if (engine === 'vertex' && status === 401)
      return 'Autentique o Thaveus no Google Cloud com as credenciais padrão do aplicativo.'
    if (engine === 'vertex' && status === 403)
      return 'Confira o acesso ao projeto e a ativação da API do Vertex AI no Google Cloud.'
    if (engine === 'gemini' && status === 402)
      return 'O Gemini exige pagamento. Confira o saldo e a cobrança do projeto no Google AI Studio.'
    if (status === 429) return name + ' atingiu o limite de uso. Confira a cota ou tente mais tarde.'
    if (status === 401 || code === 'API_KEY_INVALID')
      return name + ' recusou a chave da API. Confira a configuração.'
    if (status === 403) return name + ' negou acesso. Confira as permissões da chave e do modelo.'
    if (status === 404) return 'Modelo indisponível em ' + name + '. Confira o modelo configurado.'
    if (status === 400) return name + ' recusou o pedido. Confira o modelo e o tamanho do relato.'
    return 'Falha de comunicação com ' + name + '. Tente novamente ou escolha outro modelo.'
  }
  if (error instanceof InvalidRevision && error.message) return name + ' ' + error.message
  if (error instanceof SyntaxError || error instanceof InvalidRevision)
    return name + ' devolveu uma revisão incompleta. Tente novamente ou divida o relato.'
  return 'Não consegui revisar agora. Seu texto continua aqui. Tente novamente ou edite à mão.'
}

export class InvalidRevision extends Error {}

async function post(url: string, headers: Record<string, string>, body: unknown, timeout = 80000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ProviderError(res.status, data?.error?.details?.[0]?.reason)
  }
  return res
}

export async function vertexToken() {
  const audience = process.env.THAVEUS_WIF_AUDIENCE
  if (!audience) return auth.getAccessToken()
  const res = await post('https://sts.googleapis.com/v1/token', {}, {
    audience,
    grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
    requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
    subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    subjectToken: await getVercelOidcToken(),
  }, 15000)
  return (await res.json()).access_token as string
}

export async function vertexRequest(model: string, body: object, timeout = 80000) {
  const token = await vertexToken().catch(() => null)
  if (!token) throw new ProviderError(401)
  const project = projectId()
  return meterVertex(model, () => post(
    'https://aiplatform.googleapis.com/v1/projects/' +
      project +
      '/locations/global/publishers/google/models/' +
      encodeURIComponent(model) +
      ':generateContent',
    { Authorization: 'Bearer ' + token, 'X-Goog-User-Project': project },
    body,
    timeout,
  ))
}

export function draftModel() {
  return process.env.THAVEUS_VERTEX_DRAFT_MODEL?.trim() || ''
}

export async function runVertexStage(
  stage: Stage,
  system: string,
  payload: object,
  responseSchema: object,
  notify: Notify,
) {
  const model = draftModel()
  if (!model || !projectId()) throw new InvalidRevision('não tem um modelo de redação configurado.')
  notify({ stage })
  const start = Date.now()
  const res = await vertexRequest(
    model,
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        ...(model.startsWith('gemini-3')
          ? { thinkingConfig: { thinkingLevel: stage === 'review' || stage === 'verify' ? 'MEDIUM' : 'LOW' } }
          : {}),
      },
    },
    120000,
  )
  const data = await res.json()
  notify({ stage, usage: measure(stage, model, Date.now() - start, data.usageMetadata) })
  const candidate = data.candidates?.[0]
  if (candidate?.finishReason !== 'STOP')
    throw new InvalidRevision('não completou esta etapa. O relato foi preservado.')
  const raw = candidate.content?.parts
    ?.filter((part: { thought?: boolean }) => !part.thought)
    .map((p: { text?: string }) => p.text)
    .join('')
  return JSON.parse(raw)
}

export async function complete(
  id: Engine,
  system: string,
  content: string,
  focused: boolean | 'audit' | 'chronicle' = false,
) {
  const option = models().find((o) => o.id === id && o.enabled)
  if (!option || id === 'local') throw new Error('Modelo indisponível')
  const model = option.model
  if (id === 'claude') {
    const res = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: 8192, system, messages: [{ role: 'user', content }] },
    )
    const data = await res.json()
    return data.content.find((part: { type: string }) => part.type === 'text')?.text
  }
  if (id === 'gemini' || id === 'vertex') {
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: content }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        ...((focused === 'audit' || focused === 'chronicle') &&
          model.startsWith('gemini-3.1-flash-lite') && { thinkingConfig: { thinkingLevel: 'MEDIUM' } }),
        ...(focused === 'chronicle' && {
          responseSchema: {
            type: 'OBJECT',
            properties: {
              paragraphs: {
                type: 'ARRAY',
                description:
                  'Um parágrafo por foco narrativo. Separe apresentação e história quando houver ambas.',
                items: {
                  type: 'OBJECT',
                  properties: {
                    quotes: {
                      type: 'ARRAY',
                      items: { type: 'STRING' },
                      description:
                        'Trechos breves e literais copiados de fontes. Não corrija nem abrevie as citações.',
                    },
                    text: {
                      type: 'STRING',
                      description:
                        'Parágrafo original com correções factuais mínimas. Preserve a cadência, o sujeito e os vínculos explícitos.',
                    },
                  },
                  required: ['quotes', 'text'],
                },
              },
              rules: {
                type: 'STRING',
                description: 'Uma linha por propriedade no formato Rótulo | Valor. Sem cabeçalho.',
              },
              title: { type: 'STRING' },
              reply: { type: 'STRING' },
            },
            required: ['paragraphs', 'rules', 'title', 'reply'],
          },
        }),
        ...(focused === true && {
          responseSchema: {
            type: 'OBJECT',
            properties: {
              rules: {
                type: 'STRING',
                description:
                  'Todas as regras declaradas, inclusive tipo específico, danos, condições por acerto, alcance e duração. Uma linha por propriedade no formato Rótulo | Valor. Vazio se não houver.',
              },
              title: { type: 'STRING', description: 'Título curto, até 120 caracteres' },
              story: {
                type: 'STRING',
                description:
                  'Prosa imersiva de Átrias. Proibido mencionar distâncias mesmo por extenso, números de regras, ações, dados, raridade técnica ou sintonização. Até 4000 caracteres.',
              },
              reply: { type: 'STRING', description: 'Uma ou duas frases de Thaveus, até 1200 caracteres' },
            },
            required: ['title', 'story', 'reply', 'rules'],
          },
        }),
      },
    }
    const res =
      id === 'vertex'
        ? await vertexRequest(model, body)
        : await post(
            'https://generativelanguage.googleapis.com/v1beta/models/' +
              encodeURIComponent(model) +
              ':generateContent',
            { 'x-goog-api-key': process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY! },
            body,
          )
    const data = await res.json()
    const reason = data.candidates?.[0]?.finishReason
    if (reason === 'MAX_TOKENS')
      throw new InvalidRevision('atingiu o limite de geração. Peça uma versão mais curta.')
    if (data.promptFeedback?.blockReason || (reason && reason !== 'STOP'))
      throw new InvalidRevision('interrompeu a resposta. Seu texto foi preservado.')
    return data.candidates?.[0]?.content?.parts
      ?.filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text: string }) => p.text)
      .join('')
  }
  const client = new OpenAI({ timeout: 80000, maxRetries: 0 })
  const result = await client.chat.completions.create({
    model,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content },
    ],
  })
  return result.choices[0]?.message.content
}

// Automatic replies and explicitly selected reading passages only.
export async function narrate(reply: string) {
  if (!hasNarrator()) return null
  try {
    const url =
      'https://api.elevenlabs.io/v1/text-to-speech/' +
      encodeURIComponent(process.env.ELEVENLABS_VOICE_ID!) +
      '?output_format=mp3_44100_128'
    const res = await post(
      url,
      { 'xi-api-key': process.env.ELEVENLABS_API_KEY!, Accept: 'audio/mpeg' },
      { text: reply, model_id: 'eleven_multilingual_v2' },
      75000,
    )
    if (!res.headers.get('content-type')?.startsWith('audio/')) return null
    const bytes = Buffer.from(await res.arrayBuffer())
    return bytes.length ? 'data:audio/mpeg;base64,' + bytes.toString('base64') : null
  } catch {
    return null
  }
}
