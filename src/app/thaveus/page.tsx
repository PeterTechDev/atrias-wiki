'use client'
import { useCallback } from 'react'
import { useLedger, readProgress } from './Usage'
import type { Notify } from '@/lib/thaveusUsage'
import { ThaveusArchive } from '@/components/ThaveusArchive'
import { GameRules } from '@/components/GameRules'
import { ruleWarnings } from '@/lib/gameRules'
import { missingDoubts } from '@/lib/thaveusFidelity'
import { Shelf, useNotebook } from './Notebook'
import type { Notebook, Bookmark } from '@/lib/thaveusDraft'
import { linkMentions } from '@/lib/thaveusLinks'
import { WikiText } from '@/components/WikiText'
import { suggestSubject } from '@/lib/thaveusIntent'
import { Desk, guides, Lookup, type Subject } from './Desk'
import { greetings } from '@/lib/thaveusGreetings'
import { labels, pageUrl, type Entry, type Change } from '@/lib/thaveus'
import Link from 'next/link'
import { Portrait, useSpeech, greeting } from './Portrait'
import { engineNames, type Narrator, type Engine } from '@/lib/thaveus'
import { Check } from 'lucide-react'
import { passages, preferredVoice, readPassages } from '@/lib/thaveusReadings'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { useUnsavedChanges } from '@/components/useUnsavedChanges'
import { localRevision, type Draft, type Catalog, type Result, type Revision } from '@/lib/thaveus'
import Readings from './Readings'
import Voice from './Voice'
import { Records } from './Records'
import styles from './page.module.css'

async function send<T>(userId: string, payload?: FormData | object, notify?: Notify): Promise<T> {
  const form = payload instanceof FormData
  const res = await fetch('/api/wiki/thaveus', {
    method: payload ? 'POST' : 'GET',
    headers: {
      ...(notify ? { Accept: 'application/x-ndjson' } : {}),
      'X-Wiki-Account': userId,
      ...(form ? {} : { 'Content-Type': 'application/json' }),
    },
    body: form ? payload : JSON.stringify(payload),
  })
  if (notify && res.headers.get('content-type')?.includes('application/x-ndjson'))
    return readProgress<T>(res, notify)
  const data = await res.json().catch(() => null)
  if (!res.ok || !data)
    throw Error(data?.error || 'Falha de conexão. Confira a wiki antes de repetir a operação.')
  return data
}

type Turn = {
  narrator: Narrator
  speech?: string | null
  draft: Draft
  reply: string
  history: Revision['history']
}
const today = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export default function Page() {
  const { user, loading } = useAuth()
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        {(!user || loading) && <Portrait />}
        {loading ? (
          <p role="status">Abrindo o livro…</p>
        ) : user ? (
          <Workshop key={user.id} userId={user.id} />
        ) : (
          <article>
            <h2>Vamos escrever?</h2>
            <Link href="/login?next=/thaveus">Entrar para contar uma história →</Link>
          </article>
        )}
      </div>
    </main>
  )
}

function Workshop({ userId }: { userId: string }) {
  const request = useCallback(<T,>(payload?: FormData | object, notify?: Notify) => send<T>(userId, payload, notify), [userId])
  const [section, setSection] = useState<Subject>()
  const [intro, setIntro] = useState(0)
  const [name, setName] = useState('')
  const [target, setTarget] = useState<Change>()
  const lookup = section && section !== 'session' && !target
  const ledger = useLedger(userId)
  const voiceKey = 'thaveus.voice.' + userId
  const [source, setSource] = useState<Entry>()
  const messageBox = useRef<HTMLTextAreaElement>(null)
  const [catalog, setCatalog] = useState<Catalog>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const speech = useSpeech()
  const [clips, setClips] = useState(new Map<string, string>())
  const [archiveVersion, refreshArchive] = useState(0)
  const savedReadings = useRef(new Set<string>())
  const reportId = useRef('')
  function report() {
    const id = (reportId.current ||= book.bookmark()?.id ?? crypto.randomUUID())
    setAudioReport(id)
    return id
  }
  const reading = useRef(false)
  const [readingText, setReadingText] = useState('')
  const [phase, setPhase] = useState<'idle' | 'listening' | 'thinking'>('idle')
  const [mode, setMode] = useState('single')
  const [engine, setEngine] = useState<Engine>('local')
  const [narrator, setNarrator] = useState<Narrator>('off')
  const [voice, setVoice] = useState(false)

  const [dialogue, setDialogue] = useState<
    { message: string; reply: string; sources: Result[]; repetido: boolean }[]
  >([])
  const [followup, setFollowup] = useState('')
  const last = dialogue.at(-1)
  const [original, setOriginal] = useState('')
  const [instruction, setInstruction] = useState('')
  const [turn, setTurn] = useState<Turn>()
  const [undo, setUndo] = useState<Turn[]>([])
  const [chapter, setChapter] = useState(true)
  const [campaign, setCampaign] = useState(0)
  const [number, setNumber] = useState('1')
  const [date, setDate] = useState(today)
  const [autoLinks, setAutoLinks] = useState(true)
  const [audioReport, setAudioReport] = useState<string>()
  const [preview, setPreview] = useState(false)
  const [results, setResults] = useState<Result[]>()
  const draft = turn?.draft

  const book = useNotebook(
    request,
    catalog && (original || dialogue.length || followup || draft || name || target)
      ? {
          section,
          name,
          target,
          engine,
          original,
          instruction,
          followup,
          dialogue,
          turn,
          undo,
          chapter,
          campaign: catalog.campaigns[campaign].slug,
          number,
          date,
          autoLinks,
          reportId: audioReport,
        }
      : null,
  )
  useUnsavedChanges(!results && (voice || book.dirty || !!busy))
  useEffect(() => {
    let active = true
    request<Catalog>()
      .then((c) => {
        if (active) {
          setIntro(Math.floor(Math.random() * greetings.length))
          const path = new URLSearchParams(location.search).get('pagina')
          setSource(c.entries.find((entry) => pageUrl(entry.type, entry.slug) === path))
          setCatalog(c)
          let saved = null
          try {
            saved = localStorage.getItem(voiceKey)
          } catch {
            /* Storage unavailable. */
          }
          setNarrator(preferredVoice(saved, c))
          setEngine(c.engines.find((e) => e.enabled)?.id || 'local')
          setNumber(String(c.campaigns[0]?.next ?? 1))
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [voiceKey])
  if (results)
    return (
      <>
        <Portrait line="A tinta secou. Sua história já faz parte dos arquivos." />
        <article>
          <h2>Registro publicado</h2>
          <p>A tinta secou. Aqui estão as páginas desta história.</p>
          {results.map((r) => (
            <p key={r.href}>
              <Link href={r.href}>{r.name} ↗</Link>
            </p>
          ))}
          <button onClick={() => location.reload()}>Contar outra história</button>
        </article>
      </>
    )
  if (!catalog)
    return (
      <>
        <Portrait />
        <article>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button onClick={() => location.reload()}>Tentar novamente</button>
            </>
          ) : (
            <p role="status">Consultando o índice…</p>
          )}
        </article>
      </>
    )
  const c = catalog
  function resume(mark: Bookmark, s: Notebook) {
    speech.stop()
    const dest = c.campaigns.findIndex((o) => o.slug === s.campaign)
    const model = c.engines.find((o) => o.id === s.engine && o.enabled)
    book.load(mark, s)
    setSection(s.section)
    setName(s.name)
    setTarget(s.target)
    setEngine(model?.id ?? 'local')
    setOriginal(s.original)
    setInstruction(s.instruction)
    setFollowup(s.followup)
    setDialogue(s.dialogue)
    setTurn(s.turn)
    setUndo(s.undo)
    setChapter(s.chapter && dest >= 0)
    setCampaign(Math.max(0, dest))
    setNumber(s.number)
    setDate(s.date)
    setAutoLinks(s.autoLinks)
    setPreview(false)
    reportId.current = s.reportId || mark.id
    setAudioReport(s.reportId)
    setError(
      dest < 0 && s.chapter
        ? 'A campanha mudou. Escolha o destino novamente.'
        : !model
          ? 'O modelo anterior está indisponível. Usando o modo local.'
          : '',
    )
    window.scrollTo({ top: 0 })
  }
  const memory = book.active ? (
    <div className={styles.memory}>
      {book.status}
      <button
        disabled={book.dirty || voice || !!busy}
        onClick={() => {
          speech.stop()
          location.reload()
        }}
      >
        Salvar e sair
      </button>
    </div>
  ) : (
    <Shelf request={request} onResume={resume} disabled={!!busy || voice} />
  )

  const findings =
    target && draft
      ? ruleWarnings(
          [target.name, original, ...(turn?.history ?? []).map((h) => h.answer)].join(' '),
          draft.story,
          draft.rules,
        )
      : []
  const diceNotice = findings.length ? (
    <aside className={styles.caution}>
      <strong>Confira antes de publicar</strong>
      {findings.map((f) => (
        <p key={f}>{f}</p>
      ))}
    </aside>
  ) : null
  const doubts = draft ? missingDoubts(original, draft.story) : []
  const checkDoubts =
    doubts.length > 0 ? (
      <aside className={styles.caution}>
        <strong>Confira a incerteza no relato</strong>
        <p>O rascunho pode ter mudado ou omitido uma dúvida. Compare com suas palavras.</p>
        {doubts.map((line, i) => (
          <blockquote key={i}>{line}</blockquote>
        ))}
      </aside>
    ) : null
  const destination = c.campaigns[campaign]
  const selected =
    target && draft
      ? [{ ...target, note: draft.story, rules: draft.rules }]
      : draft?.records.filter((r) => r.action !== 'skip') || []
  const [linkedPreview, linkedRecords] =
    draft && autoLinks
      ? ([
          chapter
            ? linkMentions(draft.story, c.entries, (e) => selected.some((r) => r.id === e.id))
            : draft.story,
          selected.map((r) =>
            r.action === 'link'
              ? r
              : {
                  ...r,
                  note: linkMentions(
                    r.note,
                    c.entries,
                    (e) =>
                      e.id !== r.id &&
                      (e.type === 'character' ||
                        e.type === 'place' ||
                        e.type === 'deity' ||
                        e.name.includes(' ')),
                  ),
                },
          ),
        ] as const)
      : ([draft?.story || '', selected] as const)

  const focus = target
    ? { name: target.name, type: target.type, action: target.id ? ('append' as const) : ('create' as const) }
    : undefined
  const chatting = !!last && !draft
  const message = chatting ? followup : original
  const setMessage = chatting ? setFollowup : setOriginal
  const historyBeforeDraft = dialogue
    .slice(1)
    .map((d, i) => ({ question: dialogue[i].reply, answer: d.message.slice(0, 4000) }))
    .slice(-8)
  async function talk(spoken?: string) {
    const text = (spoken || message).trim()
    if (!text || busy) return
    if (last && original.length + text.length + 2 > 24000)
      return setError('O relato atingiu o limite. Revise o texto antes de continuar.')
    speech.stop()
    setBusy('Consultando as páginas da wiki…')
    setError('')
    try {
      const result = await request<{ reply: string; sources: Result[]; repetido: boolean; speech?: string }>({
        action: 'talk',
        mode,
        engine,
        narrator,
        focus,
        original: last ? original : text,
        draft: null,
        question: last?.reply,
        instruction: last ? text : '',
        history: historyBeforeDraft,
      })
      setDialogue([...dialogue, { ...result, message: text }])
      setOriginal(last ? original + '\n\n' + text : text)
      setFollowup('')
      top()
      if (narrator === 'elevenlabs') await listen(result.reply)
      else speech.play(narrator, result.reply, result.speech)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  function patch(update: Partial<Draft>) {
    if (turn) setTurn({ ...turn, draft: { ...turn.draft, ...update } })
  }
  function top() {
    window.scrollTo({ top: 0 })
  }
  async function revise(manual = false, spoken?: string) {
    speech.stop()
    setBusy(target ? 'Preparando a ficha…' : 'Revisando o relato…')
    setError('')
    try {
      const history = turn?.history || historyBeforeDraft
      if (draft?.records.some((r) => !r.name.trim())) {
        setError('Preencha o nome da ficha ou remova a sugestão vazia antes da revisão.')
        return
      }
      const data = {
        focus,
        original: !draft && spoken ? spoken : original,
        draft: draft || null,
        instruction: draft && spoken ? spoken : instruction,
        history,
        question: turn?.reply,
      }
      const response: { draft: Draft; reply: string; speech?: string | null; saved?: boolean } = manual
        ? localRevision(data, c.entries)
        : await request(
            { action: 'revise', mode, engine, narrator, reportId: report(), ...data },
            engine === 'vertex' && c.draftModel ? ledger.begin(setBusy) : undefined,
          )
      if (target && response.draft.story.length > 4000)
        throw Error('O texto da ficha ultrapassa 4.000 caracteres. Encurte a descrição ou peça um resumo.')
      if (narrator === 'elevenlabs' && response.speech)
        setClips(new Map(clips).set(response.reply.trim(), response.speech))
      if (response.saved) {
        savedReadings.current.add('reply:' + response.reply)
        refreshArchive((v) => v + 1)
      }
      if (response.saved === false) setError('O áudio está disponível nesta aba, mas não foi salvo na wiki.')
      setReadingText(response.reply)
      if (turn) setUndo([...undo.slice(-6), turn])
      setTurn({
        ...response,
        narrator,
        draft: target
          ? { ...response.draft, records: [] }
          : chapter
            ? response.draft
            : {
                ...response.draft,
                records: response.draft.records.map((r) =>
                  r.action === 'link' ? { ...r, action: 'skip' } : r,
                ),
              },
        history: turn ? [...history, { question: turn.reply, answer: data.instruction }].slice(-8) : [],
      })
      setInstruction('')
      top()
      if (!manual || narrator === 'device') speech.play(narrator, response.reply, response.speech)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  function review() {
    setError('')
    if (!draft) return
    if (selected.some((r) => r.action === 'link') && !chapter)
      return setError('As citações precisam de uma crônica. Confira as ações selecionadas.')
    if (instruction.trim()) return setError('Envie ou apague o pedido de revisão antes de continuar.')
    if (!draft.title.trim() || !draft.story.trim() || original.length > 24000)
      return setError('Confira o título e o relato.')
    if (chapter && (!date || !Number.isInteger(+number) || +number < 1 || +number > 99999))
      return setError('Confira a data e o número do capítulo.')
    if (!chapter && !selected.length)
      return setError('Selecione ao menos uma ficha para criar ou complementar.')
    if (selected.some((r) => !r.name.trim() || (r.action !== 'link' && !r.note.trim())))
      return setError('Preencha o nome e o texto das fichas selecionadas.')
    speech.stop()
    setPreview(true)
    top()
  }
  async function publish() {
    setBusy('Publicando…')
    setError('')
    try {
      if (linkedPreview.length > 24000 || linkedRecords.some((r) => r.note.length > 4000))
        throw Error(
          'Os links ultrapassam o limite do texto. Desative os links automáticos ou encurte o rascunho.',
        )
      const data = await request<{ results: Result[] }>({
        action: 'publish',
        bookmark: book.bookmark() ?? undefined,
        reportId: reportId.current || undefined,
        approved: true,
        ...draft,
        story: linkedPreview,
        records: linkedRecords,
        chapter: chapter ? { campaign: destination.slug, number: +number, date } : null,
      })
      setResults(data.results)
      top()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const audio = (
    <Voice
      key={lookup ? 'name' : draft ? 'revision' : 'story'}
      captureOnly={!section || !!lookup || (chatting && engine === 'local')}
      mode={c.audio}
      preferred={c.preferredMic}
      focusName={target?.name}
      onBusy={(b) => {
        if (b) speech.stop()
        setVoice(b)
      }}
      onPhase={setPhase}
      request={request}
      onText={(text, submit) => {
        if (lookup) {
          const spoken = text
            .trim()
            .replace(
              /^(?:thaveus[,\s]+)?(?:(?:eu )?quero (?:adicionar|registrar|criar|atualizar)|vou adicionar|o nome é|chama-se)\s+(?:(?:um|uma|o|a)\s+)?/i,
              '',
            )
            .replace(/^(?:item(?: mágico)?|personagem|divindade|lugar) chamad[oa] /i, '')
            .replace(/[.!?]+$/, '')
          if (spoken.length > 160)
            throw Error('Diga apenas o nome. Na próxima etapa você pode ditar a descrição.')
          setName(spoken)
          return
        }
        const next = [draft ? instruction : message, text].filter(Boolean).join(' ')
        if (next.length > (draft || chatting ? 4000 : 24000))
          throw Error('Transcrição muito longa. Divida a gravação em partes.')
        if (draft) setInstruction(next)
        else setMessage(next)
        if (submit && section) {
          if (!draft && engine !== 'local') void talk(next)
          else void revise(false, next)
        }
      }}
    />
  )
  const pose = busy ? 'thinking' : phase !== 'idle' ? phase : speech.speaking ? 'speaking' : 'idle'
  const line =
    pose === 'listening'
      ? 'Estou ouvindo. Continue…'
      : pose === 'thinking'
        ? phase === 'thinking'
          ? 'Estou passando suas palavras para o papel…'
          : busy
        : preview
          ? 'Tudo em ordem? A última palavra é sua.'
          : turn?.reply ||
            last?.reply ||
            (target?.id ? 'O que mudou desde o último registro?' : target ? guides[target.type][2] : greeting)
  const canPlay =
    !preview &&
    !busy &&
    !voice &&
    (narrator === 'device' ||
      (narrator === 'elevenlabs' && !!turn && clips.has(turn.reply.trim())) ||
      (narrator === 'windows' && narrator === turn?.narrator && !!turn?.speech))
  async function listen(text: string, kind: 'reply' | 'story' | 'original' = 'reply') {
    if (reading.current || busy || voice) return
    speech.stop()
    setReadingText(text)
    setError('')
    if (narrator !== 'elevenlabs') {
      speech.play(narrator, text, turn?.speech)
      return
    }
    const updated = new Map(clips)
    reading.current = true
    try {
      const audio = await readPassages(text, updated, async (part) => {
        setBusy('Preparando a leitura com a ElevenLabs…')
        return (await request<{ speech: string }>({ action: 'narrate', text: part })).speech
      })
      const key = kind + ':' + text
      if (!savedReadings.current.has(key))
        try {
          setBusy('Salvando a leitura na wiki…')
          await request({
            action: 'saveReading',
            reportId: report(),
            kind,
            text,
            original: original || text,
            title: draft?.title || '',
          })
          savedReadings.current.add(key)
          refreshArchive((v) => v + 1)
        } catch {
          setError('O áudio está disponível nesta aba, mas não foi salvo na wiki.')
        }
      speech.play('elevenlabs', text, audio)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
      setClips(updated)
      reading.current = false
    }
  }
  const toggleSpeech = () => (speech.speaking ? speech.stop() : void listen(line))
  function readingButton(text: string, label: string) {
    const parts = passages(text)
    if (narrator !== 'elevenlabs' || !parts.length) return null
    const cached = parts.every((part) => clips.has(part))
    const playing = speech.speaking && readingText === text
    return (
      <button
        type="button"
        disabled={voice || !!busy}
        onClick={() =>
          playing
            ? speech.stop()
            : void listen(text, label === 'resposta' ? 'reply' : label === 'crônica' ? 'story' : 'original')
        }
      >
        {playing
          ? 'Parar leitura'
          : (cached ? 'Repetir ' : 'Ouvir ') + (target && label === 'crônica' ? 'narrativa' : label)}
        {!playing && !cached && ' · usa créditos'}
      </button>
    )
  }
  function appendTo({ type, name, id, revision }: Entry) {
    setName(name)
    open(type, { type, name, id, revision, note: '', action: 'append' })
  }

  function open(s?: Subject, entry?: Change) {
    speech.stop()
    if (followup.trim()) setOriginal([original, followup].join('\n\n'))
    setFollowup('')
    setDialogue([])
    setSection(s)
    setTarget(entry)
    setChapter(s === 'session')
    setAutoLinks(true)
    setError('')
    if (!s) setName('')
    top()
  }

  const settings = (
    <details className={styles.preferences}>
      <summary>Configurações</summary>{' '}
      <div className={styles.settings}>
        <label>
          Modelo
          <select
            disabled={voice || chatting}
            value={engine}
            onChange={(e) => setEngine(e.target.value as Engine)}
          >
            {c.engines.map((o) => (
              <option key={o.id} value={o.id} disabled={!o.enabled}>
                {engineNames[o.id]}
                {o.enabled ? '' : o.id === 'vertex' ? ' · sem projeto' : ' · sem chave'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Voz de Thaveus
          <select
            disabled={voice}
            value={narrator}
            onChange={(e) => {
              speech.stop()
              const next = e.target.value as Narrator
              setNarrator(next)
              try {
                localStorage.setItem(voiceKey, next)
              } catch {
                // The current tab can still use the selected voice.
              }
            }}
          >
            <option value="off">Só texto</option>
            {c.windows && <option value="windows">Windows · local</option>}
            <option value="device">Navegador</option>
            <option value="elevenlabs" disabled={!c.elevenlabs}>
              {c.elevenlabs ? 'ElevenLabs' : 'ElevenLabs · configurar'}
            </option>
          </select>
        </label>
        {engine !== 'local' && (
          <label>
            Modo de escrita
            <select disabled={!!busy} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="single">Thaveus · agente único</option>
              <option value="legacy">Fluxo anterior</option>
            </select>
          </label>
        )}
        {engine === 'vertex' && c.draftModel && (
          <small>
            Rascunhos · {c.draftModel} · {mode === 'single' ? 'Uma chamada por rascunho' : 'Cinco etapas'}
          </small>
        )}
        {engine === 'vertex' && ledger.panel}
        {narrator !== 'off' && (
          <small>
            {narrator === 'elevenlabs'
              ? 'Cada nova resposta é enviada à ElevenLabs e usa créditos. Ouvir o relato ou a crônica envia o texto escolhido. A wiki guarda o áudio e o relato em Minhas leituras, só para você. Repetir é grátis.'
              : narrator === 'windows'
                ? 'O Windows lerá a próxima resposta em português.'
                : 'O navegador lerá a resposta em voz alta.'}
          </small>
        )}
        {draft && engine !== 'local' && (
          <small>A próxima revisão enviará o relato e a conversa para {engineNames[engine]}.</small>
        )}
      </div>
    </details>
  )
  const warning =
    narrator === 'elevenlabs' ? (
      <small>Novas respostas em voz usam créditos da ElevenLabs. Repetir é grátis.</small>
    ) : null
  const suggestion = !section ? suggestSubject(original, c.entries) : undefined
  function choose(s: Subject) {
    if (s !== 'session') setName(suggestSubject(original, c.entries, s)?.name || '')
    open(s)
  }
  if (!section) {
    const play = (i: number) =>
      speech.play('elevenlabs', greetings[i], '/audio/thaveus/welcome-' + i + '.mp3')
    return (
      <>
        <Portrait
          pose={pose}
          line={phase === 'idle' && !busy ? last?.reply || greetings[intro] : line}
          warning={speech.warning}
          toggle={voice || busy || last ? undefined : () => (speech.speaking ? speech.stop() : play(intro))}
        />
        <article>
          <div className={styles.toolbar}>
            <h2>O que vamos registrar?</h2>
            {settings}
          </div>
          {memory}
          {source && !original && !last && !voice && !busy && (
            <div className={styles.suggestion}>
              <p>Quer falar sobre <strong>{source.name}</strong>?</p>
              <div className={styles.row}>
                {engine !== 'local' && (
                  <button
                    className={styles.primary}
                    onClick={() => {
                      setOriginal('O que sabemos sobre ' + source.name + '?')
                      messageBox.current?.focus()
                    }}
                  >
                    Preparar pergunta
                  </button>
                )}
                <button onClick={() => appendTo(source)}>Acrescentar à página</button>
                <button onClick={() => {
                  setSource(undefined)
                  messageBox.current?.focus()
                }}>Outro assunto</button>
              </div>
            </div>
          )}
          {c.canReadArchive && <ThaveusArchive />}
          {last && (
            <div className={styles.dialog} aria-live="polite">
              <p>
                <strong>Thaveus</strong> · {last.reply}
              </p>
              {last.sources.length > 0 && (
                <small>
                  Páginas consultadas ·{' '}
                  {last.sources.map((e) => (
                    <a key={e.href} href={e.href} target="_blank" rel="noreferrer">
                      {e.name} ↗{' '}
                    </a>
                  ))}
                </small>
              )}
              <details>
                <summary>Conversa até aqui</summary>
                {dialogue.map((d, i) => (
                  <div key={i}>
                    <p>Você · {d.message}</p>
                    <p>Thaveus · {d.reply}</p>
                  </div>
                ))}
              </details>
              {readingButton(last.reply, 'resposta')}
            </div>
          )}
          <fieldset disabled={!!busy}>
            {audio}
            <label>
              {last ? 'Continuar a conversa' : 'Conte do seu jeito'}
              <textarea
                ref={messageBox}
                rows={3}
                placeholder="O Idris emprestou a bússola ao Gizmo…"
                value={message}
                readOnly={voice}
                maxLength={last ? 4000 : 24000}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {engine !== 'local' && (last || original.trim()) && (
              <>
                <div className={styles.row}>
                  <button disabled={voice || !message.trim()} onClick={() => talk()}>
                    {last ? 'Responder' : 'Perguntar ao Thaveus'}
                  </button>
                </div>
                {warning}
                <small>Conversa e trechos públicos enviados para {engineNames[engine]}.</small>
              </>
            )}
            {busy && <p role="status">{busy}</p>}
            {error && <p role="alert">{error}</p>}
            <fieldset disabled={voice}>
              {suggestion && (
                <div className={styles.suggestion} aria-live="polite">
                  <small>Sugestão de Thaveus</small>
                  {suggestion.entry ? (
                    <button
                      className={styles.primary}
                      onClick={() => appendTo(suggestion.entry!)}
                    >
                      Acrescentar a {suggestion.entry.name}
                    </button>
                  ) : (
                    <button className={styles.primary} onClick={() => choose(suggestion.type)}>
                      {suggestion.type === 'session'
                        ? 'Preparar relato de sessão'
                        : labels[suggestion.type] +
                          (suggestion.name ? ' · ' + suggestion.name : ' · Escolher nome')}
                    </button>
                  )}
                </div>
              )}
              <details className={styles.categories} key={suggestion ? 'suggest' : 'pick'} open={!suggestion}>
                <summary>{suggestion ? 'Escolher outro destino' : 'Escolher tipo de registro'}</summary>
                <Desk choose={choose} />
              </details>
            </fieldset>
          </fieldset>
          <div className={styles.row}>
            <button
              disabled={voice || !!busy}
              onClick={() => {
                const next = (intro + 1) % greetings.length
                setIntro(next)
                play(next)
              }}
            >
              Ouvir outra saudação
            </button>
            <small>Voz gravada · sem gastar créditos</small>
          </div>
          <Readings refresh={archiveVersion} onListen={speech.stop} />
        </article>
      </>
    )
  }
  if (section !== 'session' && !target)
    return (
      <>
        <Portrait
          pose={pose}
          line={
            phase === 'idle' ? 'Diga o nome. Vou procurá-lo nos meus livros antes de molhar a pena.' : line
          }
        />
        <article>
          <button className={styles.back} disabled={voice} onClick={() => open()}>
            ← Escolher outro assunto
          </button>
          <h2>{section === 'item' ? 'Item mágico' : labels[section]} · Qual é o nome?</h2>
          {book.active && memory}
          {!original && audio}
          <label>
            Nome ou título
            <input
              maxLength={160}
              placeholder={guides[section][1]}
              readOnly={voice}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <fieldset disabled={voice}>
            <Lookup kind={section} entries={c.entries} name={name} choose={(entry) => open(section, entry)} />
          </fieldset>
        </article>
      </>
    )
  return (
    <>
      <Portrait
        pose={pose}
        line={line}
        warning={speech.warning}
        toggle={canPlay || speech.speaking ? toggleSpeech : undefined}
      />
      <article>
        {book.active && memory}
        {!draft && (
          <button
            className={styles.back}
            disabled={voice || !!busy}
            onClick={() => {
              // Preserve dictated text while the player changes destination.
              reportId.current = ''
              setAudioReport(undefined)
              savedReadings.current.clear()
              open(target && !original ? section : undefined)
            }}
          >
            {target && !original ? '← Voltar à busca' : '← Escolher outro assunto'}
          </button>
        )}
        {target && (
          <h3>
            {target.id ? 'Acrescentar a' : 'Criar'} · {target.name}
          </h3>
        )}
        <fieldset disabled={!!busy}>
          {!preview && settings}
          {!draft ? (
            <>
              <h2>
                {chatting
                  ? 'Conversa com Thaveus'
                  : target
                    ? target.id
                      ? 'O que deseja acrescentar?'
                      : 'Como devo descrever essa página?'
                    : 'O que aconteceu à mesa?'}
              </h2>
              {!last && target && (
                <p>{target.id ? 'O texto anterior será preservado.' : guides[target.type][2]}</p>
              )}
              {last && (
                <>
                  <details>
                    <summary>Conversa até aqui · {dialogue.length}</summary>
                    {dialogue.map((d, i) => (
                      <div key={i}>
                        <p>Você · {d.message}</p>
                        <p>Thaveus · {d.reply}</p>
                      </div>
                    ))}
                  </details>
                  <div className={styles.dialog} aria-live="polite">
                    <p>
                      <strong>Thaveus</strong> · {last.reply}
                    </p>
                    {last.sources.length > 0 && (
                      <small>
                        Páginas consultadas ·{' '}
                        {last.sources.map((e) => (
                          <a key={e.href} target="_blank" rel="noreferrer" href={e.href}>
                            {e.name} ↗{' '}
                          </a>
                        ))}
                      </small>
                    )}
                    {readingButton(last.reply, 'resposta')}
                  </div>
                </>
              )}
              {audio}
              <label>
                {chatting ? 'Sua resposta' : target ? 'Descrição' : 'Seu relato'}
                <textarea
                  rows={chatting ? 2 : 4}
                  maxLength={chatting ? Math.min(4000, Math.max(0, 24000 - original.length - 2)) : 24000}
                  placeholder={
                    chatting
                      ? 'Acrescente um detalhe ou faça uma pergunta…'
                      : target
                        ? 'Conte os detalhes a Thaveus…'
                        : 'Thaveus, na última sessão…'
                  }
                  readOnly={voice}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              {warning}
              <small>
                {engine !== 'local'
                  ? 'Conversa e trechos públicos enviados para ' + engineNames[engine] + '.'
                  : 'Modo local · O escriba preserva seu texto e procura nomes no índice.'}{' '}
                O áudio não será publicado.
              </small>
              <div className={styles.row}>
                {engine !== 'local' && (
                  <button
                    className={styles.primary}
                    disabled={voice || !message.trim()}
                    onClick={() => talk()}
                  >
                    {last ? 'Responder' : 'Conversar com Thaveus'}
                  </button>
                )}
                <button
                  className={last && !message.trim() ? styles.primary : undefined}
                  hidden={!!last?.repetido}
                  disabled={voice || !original.trim() || !!followup.trim() || !!last?.repetido}
                  onClick={() => revise()}
                >
                  {last ? 'Montar a página' : 'Preparar rascunho'}
                </button>
                {last?.repetido && <small>Nenhuma alteração proposta.</small>}
                {readingButton(original, 'relato')}
                {!last && engine !== 'local' && (
                  <button disabled={voice || !original.trim()} onClick={() => revise(true)}>
                    Usar texto original
                  </button>
                )}
              </div>
            </>
          ) : preview ? (
            <>
              <h2>Conferir antes de publicar</h2>
              {diceNotice}
              {checkDoubts}
              <p>Somente o texto abaixo ficará público.</p>
              <label className={styles.toggle}>
                <input type="checkbox" checked={autoLinks} onChange={(e) => setAutoLinks(e.target.checked)} />
                Vincular nomes reconhecidos
              </label>
              {chapter && (
                <div className={styles.record}>
                  <small>
                    {destination.initial ? 'Criar campanha · ' : ''}
                    {destination.name} · Capítulo {number} · {date}
                  </small>
                  <h3>{draft.title}</h3>
                  <p>
                    <WikiText newTab text={linkedPreview} />
                  </p>
                  {selected.length > 0 && <p>Ver também · {selected.map((r) => r.name).join(' · ')}</p>}
                </div>
              )}
              {linkedRecords
                .filter((r) => r.action !== 'link')
                .map((r, i) => (
                  <div className={styles.record} key={i}>
                    <small>
                      {r.action === 'create' ? 'Criar página' : 'Acrescentar bloco · ' + draft.title}
                    </small>
                    <h3>{r.name}</h3>
                    <p>
                      <WikiText newTab text={r.note} />
                    </p>
                    <GameRules text={r.rules} preview />
                  </div>
                ))}
              <div className={styles.row}>
                <button
                  onClick={() => {
                    setPreview(false)
                    setError('')
                    top()
                  }}
                >
                  Voltar à revisão
                </button>
                <button className={styles.primary} disabled={book.dirty} onClick={publish}>
                  <Check size={18} />
                  Aprovar e publicar
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>Revisar rascunho</h2>
              {checkDoubts}
              <details>
                <summary>Relato original e conversa</summary>
                <p>{original}</p>
                {dialogue.map((d, i) => (
                  <p key={i}>Thaveus · {d.reply}</p>
                ))}
                {turn.history.map((h, i) => (
                  <div key={i}>
                    <p>Thaveus · {h.question}</p>
                    <p>Você · {h.answer}</p>
                  </div>
                ))}
              </details>
              <div className={styles.record}>
                <h3>{target && !target.id ? target.name : draft.title}</h3>
                <p>
                  <WikiText newTab text={target ? linkedRecords[0]?.note || draft.story : linkedPreview} />
                </p>
                {target && <GameRules text={draft.rules} preview />}
                {diceNotice}
              </div>
              {target && !draft.rules && engine !== 'local' && (
                <button
                  disabled={voice || !!instruction.trim()}
                  onClick={() =>
                    revise(
                      false,
                      'Reescreva a narrativa na voz de um cronista de Átrias. Separe todos os dados técnicos presentes no relato original em Informações de jogo, preservando as correções posteriores e sem acrescentar fatos.',
                    )
                  }
                >
                  Separar narrativa e regras{narrator === 'elevenlabs' ? ' · usa créditos' : ''}
                </button>
              )}
              <details>
                <summary>Editar texto à mão</summary>
                {(!target || target.id) && (
                  <label>
                    {target ? 'Título do acréscimo' : 'Título'}
                    <input
                      maxLength={120}
                      value={draft.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  {target ? 'Narrativa' : 'Crônica'}
                  <textarea
                    rows={4}
                    maxLength={target ? 4000 : 24000}
                    value={draft.story}
                    onChange={(e) => patch({ story: e.target.value })}
                  />
                </label>
                {target && (
                  <label>
                    Informações de jogo · opcional
                    <textarea
                      rows={5}
                      maxLength={4000}
                      value={draft.rules || ''}
                      placeholder="Uma linha por regra, por exemplo Dano | 1d8"
                      onChange={(e) => patch({ rules: e.target.value })}
                    />
                    <small>Separe o nome e o valor com |. Deixe em branco para ocultar a seção.</small>
                  </label>
                )}
              </details>
              <section className={styles.dialog}>
                <p aria-live="polite">
                  <strong>Thaveus</strong> · {turn.reply}
                </p>
                <div className={styles.row}>
                  {readingButton(turn.reply, 'resposta')}
                  {readingButton(original, 'relato original')}
                  {readingButton(draft.story, 'crônica')}
                  {narrator !== 'elevenlabs' && canPlay && (
                    <button type="button" onClick={toggleSpeech}>
                      {speech.speaking ? 'Parar voz' : 'Ouvir resposta'}
                    </button>
                  )}
                </div>
                {audio}
                {warning}
                <label>
                  O que devo mudar?
                  <textarea
                    maxLength={4000}
                    rows={2}
                    readOnly={voice}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder="Troque cobre por prata"
                  />
                </label>
                <small>
                  {engine !== 'local'
                    ? 'Peça uma mudança ou responda à pergunta do escriba.'
                    : 'Modo local · Use “Troque X por Y”, “Remova X”, “Acrescente X”, “Crie a ficha de X” ou “Título: X”.'}
                </small>
                <div className={styles.row}>
                  <button disabled={voice || !instruction.trim()} onClick={() => revise()}>
                    Enviar revisão
                  </button>
                  {!!undo.length && (
                    <button
                      disabled={voice}
                      onClick={() => {
                        speech.stop()
                        setTurn(undo.at(-1))
                        setUndo(undo.slice(0, -1))
                        setError('')
                      }}
                    >
                      Desfazer revisão
                    </button>
                  )}
                </div>
              </section>
              {!target && (
                <details className={styles.destination}>
                  <summary>
                    {chapter
                      ? (destination.initial ? 'Criar campanha · ' : '') +
                        destination.name +
                        ' · Cap. ' +
                        number +
                        ' · ' +
                        date
                      : 'Somente fichas'}{' '}
                    · Editar
                  </summary>
                  <label className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={chapter}
                      onChange={(e) => {
                        setChapter(e.target.checked)
                        if (!e.target.checked)
                          patch({
                            records: draft.records.map((r) =>
                              r.action === 'link' ? { ...r, action: 'skip' } : r,
                            ),
                          })
                      }}
                    />
                    Publicar também em Sessões
                  </label>
                  {chapter && (
                    <>
                      <label>
                        Campanha
                        <select
                          value={campaign}
                          onChange={(e) => {
                            setCampaign(+e.target.value)
                            setNumber(String(c.campaigns[+e.target.value].next))
                          }}
                        >
                          {c.campaigns.map((v, i) => (
                            <option key={v.slug} value={i}>
                              {v.initial ? 'Criar · ' : ''}
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className={styles.pair}>
                        <label>
                          Capítulo
                          <input
                            type="number"
                            min="1"
                            max="99999"
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                          />
                        </label>
                        <label>
                          Data da sessão
                          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                        </label>
                      </div>
                    </>
                  )}
                </details>
              )}
              {!target && (
                <details className={styles.destination}>
                  <summary>
                    Fichas e referências · {selected.length} de {draft.records.length} selecionadas
                    {selected.length > 0 ? ' · ' + selected.map((r) => r.name).join(', ') : ''}
                  </summary>
                  <Records
                    chapter={chapter}
                    rows={draft.records}
                    entries={c.entries}
                    change={(records) => patch({ records })}
                  />
                </details>
              )}
              <div className={styles.row}>
                <button className={styles.primary} disabled={voice} onClick={review}>
                  Conferir publicação
                </button>
                <button
                  disabled={voice}
                  onClick={() => {
                    if (confirm('Descartar as revisões e voltar ao relato original?')) {
                      speech.stop()
                      savedReadings.current.clear()
                      reportId.current = ''
                      setAudioReport(undefined)
                      setClips(new Map())
                      setDialogue([])
                      setTurn(undefined)
                      setInstruction('')
                      setUndo([])
                      setError('')
                      top()
                    }
                  }}
                >
                  Descartar revisões
                </button>
              </div>
            </>
          )}
        </fieldset>
        {busy && (
          <p
            role="status"
            ref={(el) => {
              el?.scrollIntoView({ block: 'nearest' })
            }}
          >
            {busy}
          </p>
        )}
        {error && (
          <p
            role="alert"
            ref={(el) => {
              el?.scrollIntoView({ block: 'nearest' })
            }}
          >
            {error}
          </p>
        )}
      </article>
    </>
  )
}
