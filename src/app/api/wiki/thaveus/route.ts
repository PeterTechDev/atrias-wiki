import { metered } from '@/db/queries/thaveusMeter'
import { db } from '@/db'
import { sql } from 'drizzle-orm'

async function takeCall(owner: string) {
  const counter = await db.execute(sql`insert into thaveus_private.usage_hour as u(owner_id,bucket,calls)
    values(${owner},date_trunc('hour',now()),1)
    on conflict(owner_id) do update set bucket=excluded.bucket,
      calls=case when u.bucket=excluded.bucket then u.calls+1 else 1 end
    where u.bucket<>excluded.bucket or u.calls<60 returning calls`)
  return !!counter.rows.length
}
const limited = () => fail('Limite de IA por hora atingido. Tente na próxima hora.',429)
import { soulConversation } from '@/lib/thaveusSingle'
import { isWikiDM } from '@/lib/wikiPermissions'
import { bookmark } from '@/lib/thaveusDraft'
import { shelf, resume, saveNotebook, removeNotebook } from '@/db/queries/thaveusDraft'
import { conversation } from '@/lib/thaveusPersona'
import type { Notify } from '@/lib/thaveusUsage'
import { complete, draftModel } from '@/lib/thaveusProviders'
import { publicSources } from '@/db/queries/thaveus'
import { readingSchema, saveReading, voiceClip } from '@/db/queries/thaveusAudio'
import { z } from 'zod'
import { NextResponse } from 'next/server'
import { classifyWikiMember, wikiEditingDisabled } from '@/lib/wikiAuth'
import { canReadLocally, windowsSpeech } from '@/lib/thaveusWindows'
import { models, hasNarrator, narrate, revisionError } from '@/lib/thaveusProviders'
import { restoreFocus, restoreWikiNames, speechVocabulary } from '@/lib/thaveusVocabulary'
import { reviseSchema } from '@/lib/thaveus'
import { revise, transcribe, voiceMode } from '@/lib/thaveusServer'
import { publicIndex, destinations, publish, Conflict } from '@/db/queries/thaveus'
import { EntityWriteError } from '@/db/queries/entities'
import { duplicateError } from '@/db/queries/entityEditing'
import { ZodError } from 'zod'

export const maxDuration = 300
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const ok = (data: unknown) => NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } })

async function handle(req: Request) {
  if (wikiEditingDisabled()) return fail('Edição temporariamente indisponível.', 503)
  const member = await classifyWikiMember(req)
  if (member.state === 'unavailable') return fail('Não consegui verificar sua conta. Tente novamente.', 503)
  if (member.state !== 'member') return fail('Entre novamente para continuar.', 401)
  if (req.method === 'GET')
    return ok({
      canReadArchive: await isWikiDM(member.user.id),
      entries: await publicIndex(),
      campaigns: await destinations(),
      audio: voiceMode(),
      ai: !!process.env.OPENAI_API_KEY,
      engines: models(),
      draftModel: draftModel(),
      elevenlabs: hasNarrator(),
      windows: canReadLocally(),
      preferredMic: canReadLocally() ? process.env.THAVEUS_MICROPHONE?.trim() || 'Fifine' : undefined,
    })
  const multipart = req.headers.get('content-type')?.startsWith('multipart/form-data')
  if (Number(req.headers.get('content-length')) > (multipart ? 26 * 1024 * 1024 : 4000000))
    return fail('Envio muito grande.', 413)
  if (multipart) {
    if (voiceMode() === 'off') return fail('A transcrição está indisponível. Escreva o relato abaixo.', 503)
    if (!(await takeCall(member.user.id))) return limited()
    const form = await req.formData().catch(() => null)
    const audio = form?.get('audio')
    const focus = z
      .string()
      .trim()
      .max(160)
      .parse(form?.get('focusName') ?? '')
      .replace(/\s+/g, ' ')
    if (
      !(audio instanceof File) ||
      !audio.size ||
      audio.size > 4 * 1024 * 1024 ||
      !/^audio\//i.test(audio.type)
    )
      return fail('Use um áudio de até 4 MB.')
    return metered(member.user.id, 'audio', async () => {
      try {
        const [entries, campaigns] = await Promise.all([
          publicIndex().catch(() => []),
          destinations().catch(() => []),
        ])
        const names = speechVocabulary(entries, campaigns)
        const raw = await transcribe(audio, names, focus)
        const result = restoreWikiNames(restoreFocus(raw, focus, names), entries, focus)
        return result.text ? ok(result) : fail('Não ouvi palavras. Confira a gravação e tente novamente.')
      } catch {
        return fail('Não consegui transcrever agora. Tente novamente ou escreva o relato.', 503)
      }
    })
  }
  const body = await req.json().catch(() => null)
  const owner = member.user.id
  if (body?.action === 'shelf') return ok(await shelf(owner))
  if (body?.action === 'resume') return ok(await resume(owner, z.string().uuid().parse(body.id)))
  if (body?.action === 'saveNotebook')
    return ok(await saveNotebook(owner, bookmark.parse(body), body.snapshot))
  if (body?.action === 'removeNotebook') return ok(await removeNotebook(owner, bookmark.parse(body)))
  if (body?.action === 'saveReading') {
    await saveReading(owner, readingSchema.parse(body))
    return ok({ saved: true })
  }
  if (['talk','revise','narrate'].includes(body?.action) && !(await takeCall(owner))) return limited()
  if (body?.action === 'narrate') {
    if (!hasNarrator()) return fail('A ElevenLabs não está configurada.', 503)
    if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 3000)
      return fail('Envie um trecho de até 3000 caracteres.')
    const speech = await voiceClip(owner, body.text.trim(), narrate)
    return speech ? ok({ speech }) : fail('A ElevenLabs não conseguiu gerar o áudio. Tente novamente.', 503)
  }

  if (body?.action === 'talk') {
    const input = reviseSchema.parse(body)
    const engine = models().find((o) => o.enabled && o.id === body.engine)?.id
    if (!engine || engine === 'local') return fail('Escolha um modelo para conversar.')
    return metered(owner, 'talk', async () => {
      try {
        const fontes = await publicSources([input.original, input.instruction].join(' '), input.focus?.name)
        const raw = await complete(
          engine,
          body.mode === 'single' ? await soulConversation() : conversation,
          JSON.stringify({ ...input, fontes }),
        )
        const result = z
          .object({ reply: z.string().trim().min(1).max(1200), repetido: z.boolean().default(false) })
          .parse(JSON.parse(raw))
        if (result.repetido) {
          if (input.focus?.action !== 'append' || !fontes.some((f) => f.name === input.focus?.name))
            result.repetido = false
          else
            result.reply =
              'Encontrei esse detalhe na ficha de ' +
              input.focus.name +
              '. Não há nada novo para acrescentar. Se quiser, conte o que mudou.'
        }
        const speech = body.narrator === 'windows' ? await windowsSpeech(result.reply) : null
        return ok({ ...result, speech, sources: fontes.map(({ name, href }) => ({ name, href })) })
      } catch (error) {
        return fail(revisionError(engine, error), 503)
      }
    })
  }
  if (body?.action === 'revise') {
    const input = reviseSchema.parse(body)
    const choices = models()
    const choice =
      body.engine === undefined
        ? choices.find((o) => o.enabled)
        : choices.find((o) => o.id === body.engine && o.enabled)
    if (!choice) return fail('Modelo não configurado. Escolha outro na lista.')
    const prepare = (notify?: Notify) => metered(owner, 'revise', async () => {
      try {
        const sources =
          input.focus?.action === 'append' && choice.id !== 'local'
            ? await publicSources(input.original, input.focus.name)
            : []
        const result = await revise(
          input,
          await publicIndex(),
          choice.id,
          sources,
          notify,
          body.mode === 'single',
        )
        if (body.narrator === 'windows') return ok({ ...result, speech: await windowsSpeech(result.reply) })
        if (body.narrator !== 'elevenlabs') return ok(result)
        try {
          const speech = await voiceClip(owner, result.reply, narrate)
          if (!speech) return ok({ ...result, speech: null })
          const saved = await saveReading(
            owner,
            readingSchema.parse({
              reportId: body.reportId ?? crypto.randomUUID(),
              kind: 'reply',
              original: input.original,
              text: result.reply,
              title: result.draft.title,
            }),
          )
            .then(() => true)
            .catch(() => false)
          return ok({ ...result, speech, saved })
        } catch {
          return ok({ ...result, speech: null })
        }
      } catch (error) {
        return fail(revisionError(choice.id, error), 503)
      }
    })
    if (choice.id !== 'vertex' || !draftModel() || req.headers.get('accept') !== 'application/x-ndjson')
      return prepare()
    const enc = new TextEncoder()
    let cancelled = false
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: unknown) => {
          if (!cancelled) controller.enqueue(enc.encode(JSON.stringify(event) + '\n'))
        }
        try {
          const result = await prepare((event) => {
            if (req.signal.aborted || cancelled) throw Error('cancelled')
            send(event)
          })
          send({ result: await result.json() })
        } catch {
          send({ result: { error: 'Falha ao preparar o rascunho. O relato foi preservado.' } })
        } finally {
          if (!cancelled) controller.close()
        }
      },
      cancel() {
        cancelled = true
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'private, no-store',
        'X-Accel-Buffering': 'no',
      },
    })
  }
  if (body?.action === 'publish')
    return ok({
      results: await publish(
        body,
        owner,
        z.string().uuid().optional().parse(body.reportId),
        bookmark.optional().parse(body.bookmark),
      ),
    })
  return fail('Pedido inválido.')
}

async function respond(req: Request) {
  try {
    return await handle(req)
  } catch (error) {
    if (error instanceof Conflict) return fail(error.message, 409)
    if (duplicateError(error)) return fail('Endereço indisponível. Confira o nome da nova ficha.', 409)
    if (error instanceof EntityWriteError || error instanceof ZodError)
      return fail('Confira os textos, as fichas e os dados de publicação.')
    return fail('O arquivo está indisponível. Confira a wiki antes de repetir a operação.', 503)
  }
}
export { respond as GET, respond as POST }
