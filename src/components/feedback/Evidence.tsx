'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { hasSignal } from './signal'
import { Mic, ImagePlus } from 'lucide-react'
type Set<T> = (v: T) => void
type Props = {
  original?: Blob
  editing: boolean
  edit: Set<boolean>
  capture?: Blob
  show: Set<Blob | undefined>
  audio?: Blob
  record: Set<Blob | undefined>
  images: File[]
  attach: Set<File[]>
  mic: Set<boolean>
  transcript: string
  transcribe: Set<string>
  warn: Set<string>
}
type Speech = {
  lang: string
  continuous: boolean
  start(): void
  stop(): void
  onresult: (e: { results: ArrayLike<[{ transcript: string }]> }) => void
  onerror: () => void
}
export function Media({ blob }: { blob: Blob }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = blob.type.startsWith('audio') ? new Audio() : new Image()
    if (node instanceof HTMLAudioElement) node.controls = true
    else node.alt = 'Captura ou imagem anexada'
    node.src = URL.createObjectURL(blob)
    el.current?.replaceChildren(node)
    return () => {
      URL.revokeObjectURL(node.src)
      node.remove()
    }
  }, [blob])
  return <div ref={el} />
}
function Editor({
  source,
  save,
  cancel,
}: {
  source: Blob
  save: Set<Blob>
  cancel: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    history = useRef<ImageData[]>([])
  const origin = useRef<number[]>([])
  const [tool, set] = useState('Desenhar')
  useEffect(() => {
    let active = true
    createImageBitmap(source).then((img) => {
      const c = canvas.current
      if (c && active) {
        c.width = img.width
        c.height = img.height
        c.getContext('2d')!.drawImage(img, 0, 0)
      }
      img.close()
    })
    return () => {
      active = false
    }
  }, [source])
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect(),
      g = c.getContext('2d')!,
      x = ((e.clientX - r.left) * c.width) / r.width,
      y = ((e.clientY - r.top) * c.height) / r.height
    if (e.type === 'pointerdown') {
      c.setPointerCapture(e.pointerId)
      history.current.push(g.getImageData(0, 0, c.width, c.height))
      if (history.current.length > 6) history.current.shift()
      origin.current = [x, y]
      return
    }
    if (!c.hasPointerCapture(e.pointerId) || !history.current.length) return
    const [a, b] = origin.current
    g.lineWidth = 4
    g.strokeStyle = '#ff482d'
    g.fillStyle = tool === 'Ocultar' ? '#101219' : '#ffda0055'
    if (tool !== 'Desenhar') g.putImageData(history.current.at(-1)!, 0, 0)
    if (tool === 'Ocultar' || tool === 'Destacar')
      g.fillRect(a, b, x - a, y - b)
    else {
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(x, y)
      if (tool === 'Seta') {
        const t = Math.atan2(y - b, x - a)
        for (const s of [-0.5, 0.5]) {
          g.moveTo(x, y)
          g.lineTo(x - 20 * Math.cos(t + s), y - 20 * Math.sin(t + s))
        }
      } else origin.current = [x, y]
      g.stroke()
    }
  }
  return (
    <section>
      <select
        aria-label="Ferramenta"
        value={tool}
        onChange={(e) => set(e.target.value)}
      >
        {['Desenhar', 'Seta', 'Destacar', 'Ocultar'].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <canvas
        ref={canvas}
        style={{ touchAction: 'none', width: '100%' }}
        onPointerDown={draw}
        onPointerMove={draw}
        onPointerUp={draw}
      />
      <footer>
        <button
          onClick={() => {
            const prev = history.current.pop()
            if (prev) canvas.current!.getContext('2d')!.putImageData(prev, 0, 0)
          }}
        >
          Desfazer
        </button>
        <button onClick={cancel}>Cancelar</button>
        <button onClick={() => canvas.current?.toBlob((b) => b && save(b))}>
          Aplicar
        </button>
      </footer>
    </section>
  )
}
export default function Evidence(p: Props) {
  const {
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
  } = p
  const { original, editing, edit } = p,
    include = !!capture
  const [rec, set] = useState<MediaRecorder>(),
    [seconds, time] = useState(0),
    [paused, pause] = useState(false)
  const [speech, enable] = useState(false)
  const speechRef = useRef<Speech | null>(null)
  const [quiet, setQuiet] = useState(false)
  const [checking, setChecking] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [device, chooseDevice] = useState('')
  const priorSpeech = useRef('')
  const pending = useRef(false)
  const wave = useRef<HTMLCanvasElement>(null),
    stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  async function begin() {
    if (pending.current) return
    pending.current = true
    priorSpeech.current = transcript
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let tick: ReturnType<typeof setInterval> | undefined
    setQuiet(false)
    setChecking(false)
    try {
      mic(true)
      warn('')
      const ctx = new AudioContext()
      context = ctx
      await ctx.resume()
      stream = await navigator.mediaDevices.getUserMedia({
        audio: device ? { deviceId: { exact: device } } : true,
      })
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState !== 'live') throw Error('No audio input')
      void navigator.mediaDevices
        .enumerateDevices()
        .then((all) => setDevices(all.filter((d) => d.kind === 'audioinput')))
        .catch(() => {})
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000 }),
        chunks: Blob[] = []
      const an = ctx.createAnalyser()
      ctx.createMediaStreamSource(stream).connect(an)
      let duration = 0,
        last = performance.now()
      const signal = new Float32Array(an.fftSize)
      let lastSound = 0
      tick = setInterval(() => {
        const now = performance.now()
        if (recorder.state === 'recording') duration += now - last
        last = now
        if (recorder.state === 'recording') {
          an.getFloatTimeDomainData(signal)
          if (hasSignal(signal, ctx.sampleRate, 1)) lastSound = duration
          setQuiet(track.muted || duration - lastSound > 2500)
        }
        time(Math.floor(duration / 1000))
        const g = wave.current?.getContext('2d')
        if (g) {
          const data = new Uint8Array(256)
          an.getByteTimeDomainData(data)
          g.clearRect(0, 0, 256, 40)
          g.strokeStyle = '#d6bc78'
          g.beginPath()
          data.forEach((v, i) => g.lineTo(i, 20 + (v - 128) * 0.35))
          g.stroke()
        }
        if (duration >= 179500 && recorder.state !== 'inactive') recorder.stop()
      }, 80)
      const w = window as Window & {
        webkitSpeechRecognition?: new () => Speech
        SpeechRecognition?: new () => Speech
      }
      const SpeechAPI = w.SpeechRecognition || w.webkitSpeechRecognition
      const voice = speech && SpeechAPI ? new SpeechAPI() : null
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = async () => {
        clearInterval(tick)
        stream?.getTracks().forEach((t) => t.stop())
        setChecking(true)
        if (speechRef.current) voice?.stop()
        speechRef.current = null
        try {
          let blob = new Blob(chunks, { type: recorder.mimeType })
          if (blob.type.includes('webm'))
            blob = await (
              await import('@fix-webm-duration/fix')
            ).fixWebmDuration(blob, Math.max(1, Math.round(duration)), {
              logger: false,
            })
          const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
          const audible = Array.from(
            { length: decoded.numberOfChannels },
            (_, i) => i,
          ).some((i) =>
            hasSignal(decoded.getChannelData(i), decoded.sampleRate),
          )
          if (!audible) {
            warn(
              'Não detectamos som. Confira o microfone, escolha outra entrada ou escreva sua mensagem. Grave novamente antes de enviar o áudio.',
            )
            return
          }
          record(blob)
        } catch {
          warn(
            'Não foi possível verificar o áudio. Grave novamente ou escreva sua mensagem.',
          )
        } finally {
          void ctx.close()
          setChecking(false)
          pending.current = false
          mic(false)
          set(undefined)
        }
      }
      stop.current = () => {
        if (recorder.state !== 'inactive') recorder.stop()
      }
      track.onended = () => stop.current()
      recorder.start()
      set(recorder)
      pause(false)
      time(0)
      speechRef.current = voice
      if (voice) {
        voice.lang = 'pt-BR'
        voice.continuous = true
        voice.onresult = (e) =>
          transcribe(
            [
              priorSpeech.current,
              ...Array.from(e.results, (r) => r[0].transcript),
            ]
              .join(' ')
              .slice(0, 5000),
          )
        voice.onerror = () =>
          warn('Transcrição indisponível. Você ainda pode enviar o áudio.')
        try {
          voice.start()
        } catch {
          voice.onerror()
        }
      } else if (speech) warn('Transcrição indisponível neste navegador.')
    } catch {
      clearInterval(tick)
      void context?.close()
      chooseDevice('')
      stream?.getTracks().forEach((t) => t.stop())
      pending.current = false
      mic(false)
      warn(
        'Microfone indisponível. Confira as permissões ou escreva sua mensagem.',
      )
    }
  }
  return (
    <>
      {!rec && !audio && devices.length > 1 && (
        <label>
          Microfone
          <select value={device} onChange={(e) => chooseDevice(e.target.value)}>
            <option value="">Padrão do dispositivo</option>
            {devices
              .filter((d) => d.deviceId && d.deviceId !== 'default')
              .map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Microfone ' + (i + 1)}
                </option>
              ))}
          </select>
        </label>
      )}
      {checking && <p role="status">Verificando áudio…</p>}
      {rec && quiet && !paused && !checking && (
        <p role="status">
          Não detectamos som. Confira se o microfone está ativo.
        </p>
      )}
      {!rec && !audio && (
        <label>
          <input
            type="checkbox"
            checked={speech}
            onChange={(e) => enable(e.target.checked)}
          />{' '}
          Transcrever pelo serviço de voz do navegador
        </label>
      )}
      <footer>
        {checking ? null : rec ? (
          <>
            <button
              onClick={() => {
                if (paused) {
                  priorSpeech.current = transcript
                  rec.resume()
                  try {
                    speechRef.current?.start()
                  } catch {
                    warn('Transcrição interrompida.')
                  }
                } else {
                  rec.pause()
                  speechRef.current?.stop()
                }
                pause(!paused)
              }}
            >
              {paused ? 'Continuar' : 'Pausar'}
            </button>
            <button onClick={() => rec.stop()}>Finalizar · {seconds}s</button>
          </>
        ) : (
          !audio && (
            <button onClick={begin}>
              <Mic size={17} />
              Gravar áudio
            </button>
          )
        )}
        <label className="atr-file">
          <ImagePlus size={17} />
          Anexar imagem
          <input
            aria-label="Anexar imagem"
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const next = [...images, ...Array.from(e.target.files || [])]
              if (next.length > 5 || next.some((f) => f.size > 10000000))
                warn('Até 5 imagens de 10 MB cada.')
              else attach(next)
              e.target.value = ''
            }}
          />
        </label>
      </footer>
      {rec && <canvas ref={wave} width={256} height={40} />}
      {audio && (
        <>
          <Media blob={audio} />
          <button onClick={() => record(undefined)}>Remover áudio</button>
        </>
      )}
      {(audio || transcript) && (
        <label>
          Transcrição
          <textarea
            maxLength={5000}
            value={transcript}
            onChange={(e) => transcribe(e.target.value)}
          />
        </label>
      )}
      {images.map((f, i) => (
        <button key={i} onClick={() => attach(images.filter((x) => x !== f))}>
          Remover {f.name}
        </button>
      ))}
      {original ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={include}
              onChange={(e) => {
                show(e.target.checked ? original : undefined)
                edit(false)
              }}
            />{' '}
            Incluir captura da página
          </label>
          {capture &&
            (editing ? (
              <Editor
                source={capture}
                cancel={() => edit(false)}
                save={(b) => {
                  show(b)
                  edit(false)
                }}
              />
            ) : (
              <>
                <Media blob={capture} />
                <footer>
                  <button onClick={() => edit(true)}>Editar captura</button>
                  <button onClick={() => show(original)}>Restaurar</button>
                </footer>
              </>
            ))}
        </>
      ) : (
        <small>Sem captura. Você pode anexar uma imagem.</small>
      )}
    </>
  )
}
