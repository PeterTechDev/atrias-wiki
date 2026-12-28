'use client'
import { useEffect, useRef, useState } from 'react'
import { Feather, X, MessageSquare, Bug, ArrowRight } from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { usePathname } from 'next/navigation'
import { submit } from './client'
import Evidence from './Evidence'
import { observe, snapshot, selection, locate } from './context'
import './feedback.css'

export default function Feedback() {
  const path = usePathname()
  const { user } = useAuth()
  return <Widget key={path + ':' + (user?.id || 'visitor')} path={path} />
}
function Widget({ path }: { path: string }) {
  const { user, loading } = useAuth()
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [kind, choose] = useState('')
  const [message, write] = useState(''),
    [transcript, transcribe] = useState('')
  const [original, saveOriginal] = useState<Blob>(),
    [capture, show] = useState<Blob>(),
    [audio, record] = useState<Blob>(),
    [images, attach] = useState<File[]>([])
  const [busy, wait] = useState(false),
    [recording, mic] = useState(false),
    [error, warn] = useState(''),
    [protocol, finish] = useState('')
  const [quote, select] = useState<ReturnType<typeof selection>>()
  const [draft, start] = useState<ReturnType<typeof snapshot>>()
  const [editing, edit] = useState(false)
  const [preparing, prepare] = useState(false)
  const events = useRef<string[]>([])
  useEffect(() => {
    locate()
    return observe(events.current, select)
  }, [])
  async function open(selected = false) {
    if (preparing) return
    if (draft) {
      dialog.current?.showModal()
      return
    }
    const ctx = snapshot(path, events.current, selected ? quote : undefined)
    start(ctx)
    prepare(true)
    select(undefined)
    if (selected) choose('feedback')
    try {
      if (!/^\/(login|admin|me)(\/|$)/.test(path)) {
        const { default: render } = await import('html2canvas-pro')
        const canvas = await render(document.body, {
          imageTimeout: 2500,
          width: innerWidth,
          height: innerHeight,
          x: scrollX,
          y: scrollY,
          scale: Math.min(1, 1800 / innerWidth),
          logging: false,
          ignoreElements: (e) =>
            e.matches(
              '[data-feedback],input,textarea,select,[contenteditable],[data-private],iframe,video,nextjs-portal',
            ),
        })
        const image = await new Promise<Blob | undefined>((resolve) =>
          canvas.toBlob((b) => resolve(b || undefined), 'image/png'),
        )
        saveOriginal(image)
        show(image)
      }
    } catch {
      show(undefined)
    } finally {
      prepare(false)
      dialog.current?.showModal()
    }
  }
  function reset() {
    edit(false)
    saveOriginal(undefined)
    start(undefined)
    choose('')
    write('')
    record(undefined)
    show(undefined)
    attach([])
    transcribe('')
    finish('')
    warn('')
    dialog.current?.close()
  }
  async function send() {
    if (!draft || busy) return
    wait(true)
    warn('')
    try {
      const files: Record<string, Blob> = {}
      if (capture && original) files.capture = capture
      if (audio) files.audio = audio
      images.forEach((file, i) => (files['image' + (i + 1)] = file))
      const { protocol } = await submit(
        draft.attempt,
        {
          ...draft,
          member: !!user,
          account: user?.id || 'visitor',
          kind,
          message: message.trim() || transcript,
          transcript,
          context: {
            ...draft.context,
            dom: kind === 'bug' ? draft.context.dom : undefined,
          },
          events: kind === 'bug' ? draft.events : [],
        },
        files,
      )
      finish(protocol)
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div
      data-feedback
      className={
        'atr-feedback' + (/^\/(map|graph|dice)/.test(path) ? ' atr-tool' : '')
      }
    >
      <button
        ref={trigger}
        className="atr-trigger"
        aria-label="Feedback"
        aria-busy={preparing}
        aria-disabled={preparing}
        onClick={() => open()}
      >
        <Feather size={19} />
        <span>{preparing ? 'Preparando…' : 'Feedback'}</span>
      </button>
      {quote && !draft && (
        <button
          className="atr-quote"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => open(true)}
        >
          Comentar este trecho
        </button>
      )}
      <dialog
        ref={dialog}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
        aria-labelledby="atr-heading"
        onCancel={(e) => {
          if (recording || busy) e.preventDefault()
          else if (protocol) reset()
        }}
      >
        <header>
          <h2 id="atr-heading" aria-live="polite">
            {protocol
              ? 'Obrigado por contribuir!'
              : kind === 'bug'
                ? 'Reportar um problema'
                : kind
                  ? 'Enviar feedback'
                  : 'Ajude a melhorar Átrias'}
          </h2>
          <button
            aria-label="Fechar"
            disabled={busy || recording}
            onClick={() => (protocol ? reset() : dialog.current?.close())}
          >
            <X size={20} />
          </button>
        </header>
        {protocol ? (
          <section role="status">
            Recebemos seu relato #ATR-{protocol}.
            {user && <a href="/me/feedback">Acompanhar feedback</a>}
            <button onClick={reset}>Voltar para a Wiki</button>
          </section>
        ) : !kind ? (
          <section>
            <button onClick={() => choose('feedback')}>
              <MessageSquare />
              <span>
                Enviar feedback
                <small>Ideias, sugestões e correções de conteúdo</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => choose('bug')}>
              <Bug />
              <span>
                Reportar um problema
                <small>Algo não funcionou como deveria?</small>
              </span>
              <ArrowRight />
            </button>
            {user && <a href="/me/feedback">Meus feedbacks</a>}
          </section>
        ) : (
          draft && (
            <fieldset disabled={busy}>
              <small>{draft.title}</small>
              {draft.passage && <blockquote>{draft.passage}</blockquote>}
              <label>
                Sua mensagem
                <textarea
                  maxLength={5000}
                  rows={4}
                  value={message}
                  onChange={(e) => write(e.target.value)}
                  placeholder={
                    kind === 'bug'
                      ? 'O que você tentou fazer e o que aconteceu? Os dados da página e do dispositivo vão junto.'
                      : 'Descreva sua sugestão ou correção. Os dados desta página vão junto.'
                  }
                />
              </label>
              <Evidence
                {...{
                  original,
                  editing,
                  edit,
                  capture,
                  show,
                  images,
                  attach,
                  audio,
                  record,
                  mic,
                  transcript,
                  transcribe,
                  warn,
                }}
              />
              <details>
                <summary>Informações incluídas</summary>
                <pre>
                  {JSON.stringify(
                    {
                      pagina: path,
                      ...draft.context,
                      dom: kind === 'bug' ? draft.context.dom : undefined,
                      eventos: kind === 'bug' ? draft.events : undefined,
                    },
                    null,
                    2,
                  )}
                </pre>
              </details>
              {error && <p role="alert">{error}</p>}
              <footer className="atr-actions">
                <button
                  disabled={recording || editing}
                  onClick={() => choose('')}
                >
                  Voltar
                </button>
                <button disabled={recording} onClick={reset}>
                  Descartar
                </button>
                <button
                  className="primary"
                  disabled={
                    loading ||
                    editing ||
                    recording ||
                    !(message.trim() || audio || transcript.trim())
                  }
                  onClick={send}
                >
                  {busy ? 'Enviando…' : 'Enviar'}
                </button>
              </footer>
            </fieldset>
          )
        )}
      </dialog>
    </div>
  )
}
