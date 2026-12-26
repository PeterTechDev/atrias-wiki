import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Upload, AudioLines } from 'lucide-react'
import type { Catalog } from '@/lib/thaveus'
import styles from './page.module.css'

type Props = {
  captureOnly?: boolean
  focusName?: string
  preferred?: string
  mode: Catalog['audio']
  onText: (s: string, submit: boolean) => void
  request: (data: FormData) => Promise<{ text: string; corrections?: string[] }>
  onBusy: (b: boolean) => void
  onPhase: (phase: 'idle' | 'listening' | 'thinking') => void
}

export default function Voice({
  captureOnly,
  focusName,
  preferred: pinned,
  mode,
  onText,
  request,
  onBusy,
  onPhase,
}: Props) {
  const [state, setState] = useState<'idle' | 'permission' | 'recording' | 'sending'>('idle')
  const [corrections, setCorrections] = useState<string[]>([])
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const [manual, setManual] = useState<string | null>(null)
  const preferred = pinned || (inputs.some(d => /fifine/i.test(d.label)) ? 'Fifine' : undefined)
  const match = (list: MediaDeviceInfo[]) =>
    list.find(
      (d) =>
        d.kind === 'audioinput' &&
        d.deviceId &&
        d.deviceId !== 'default' &&
        d.deviceId !== 'communications' &&
        preferred &&
        d.label.toLowerCase().includes(preferred.toLowerCase()),
    )
  const device = manual ?? match(inputs)?.deviceId ?? ''
  const missing = !!preferred && manual === null && !device
  const [level, setLevel] = useState(0)
  const [limitReached, setLimitReached] = useState(false)
  const [quiet, setQuiet] = useState(false)
  const [sourceName, setSourceName] = useState('')
  const [duration, setDuration] = useState(0)
  const [monitorError, setMonitorError] = useState(false)
  const endMeter = useRef<() => void>(() => {})
  const heard = useRef(false)
  const meterReady = useRef(false)
  const started = useRef(0)
  const playback = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const devices = navigator.mediaDevices
    if (!devices?.enumerateDevices) return
    let active = true
    const refresh = () =>
      devices
        .enumerateDevices()
        .then((list) => {
          if (!active) return
          const available = list.filter(
            (d) =>
              d.kind === 'audioinput' &&
              d.deviceId &&
              d.deviceId !== 'default' &&
              d.deviceId !== 'communications',
          )
          setInputs(available)
        })
        .catch(() => {})
    void refresh()
    devices.addEventListener('devicechange', refresh)
    return () => {
      active = false
      devices.removeEventListener('devicechange', refresh)
    }
  }, [state])
  function monitor(stream: MediaStream) {
    heard.current = false
    meterReady.current = false
    setQuiet(false)
    setLevel(0)
    setMonitorError(false)
    try {
      const context = new AudioContext()
      endMeter.current = () => {
        void context.close()
      }
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      const source = context.createMediaStreamSource(stream)
      source.connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      let lastSound = performance.now()
      void context.resume().catch(() => setMonitorError(true))
      const timer = setInterval(() => {
        if (context.state !== 'running') {
          if (performance.now() - started.current > 2000) setMonitorError(true)
          return
        }
        meterReady.current = true
        analyser.getFloatTimeDomainData(samples)
        let sum = 0
        for (const v of samples) sum += v * v
        const db = 20 * Math.log10(Math.max(1e-8, Math.sqrt(sum / samples.length)))
        setLevel(Math.max(0, Math.min(100, Math.round(((db + 65) * 100) / 60))))
        if (db > -55) {
          lastSound = performance.now()
          heard.current = true
        }
        setQuiet(performance.now() - lastSound >= 3000)
      }, 100)
      endMeter.current = () => {
        clearInterval(timer)
        source.disconnect()
        void context.close()
      }
    } catch {
      endMeter.current()
      setMonitorError(true)
    }
  }
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const recorder = useRef<MediaRecorder | null>(null)
  const [audio, setAudio] = useState<File>()
  const [url, setUrl] = useState('')
  const [seconds, setSeconds] = useState(0)

  const [error, setError] = useState('')
  const recording = state === 'recording'
  const busy = state !== 'idle'
  useEffect(
    () => () => {
      endMeter.current()
      const r = recorder.current
      if (r) {
        r.onstop = null
        r.stream.getTracks().forEach((t) => t.stop())
      }
    },
    [],
  )
  useEffect(() => {
    if (!recording) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [recording])
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url)
  }, [url])
  function choose(file: File, length = 0) {
    if (!file.size || file.size > 4 * 1024 * 1024 || !file.type.startsWith('audio/')) {
      onBusy(!!audio)
      setError('Escolha um áudio de até 4 MB.')
      return
    }
    setError('')
    onBusy(true)
    setDuration(length)
    setAudio(file)
    setUrl(URL.createObjectURL(file))
  }
  async function start() {
    setLimitReached(false)
    setError('')
    onBusy(true)
    onPhase('idle')
    setState('permission')
    let stream: MediaStream | undefined
    try {
      playback.current?.pause()
      let selected = device
      if (manual === null) {
        let list = await navigator.mediaDevices.enumerateDevices()
        if (!list.some((d) => d.kind === 'audioinput' && d.label)) {
          // Chromium hides hardware names until permission is given. Never record this permission probe.
          const permission = await navigator.mediaDevices.getUserMedia({ audio: true })
          try {
            list = await navigator.mediaDevices.enumerateDevices()
          } finally {
            permission.getTracks().forEach((track) => track.stop())
          }
        }
        const preferredInput = match(list)
        if (preferred && !preferredInput) {
          setError('Microfone ' + preferred + ' não encontrado. Confira a conexão antes de gravar.')
          onBusy(!!audio)
          setState('idle')
          return
        }
        selected = (preferredInput ?? list.find(d => d.kind === "audioinput" && /fifine/i.test(d.label)))?.deviceId ?? ""
      }
      if (!mounted.current) return
      stream = await navigator.mediaDevices.getUserMedia({
        audio: selected ? { deviceId: { exact: selected } } : true,
      })
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const track = stream.getAudioTracks()[0]
      if (preferred && manual === null && !track?.label.toLowerCase().includes(preferred.toLowerCase())) {
        stream.getTracks().forEach((t) => t.stop())
        setError('A entrada não corresponde ao ' + preferred + '. Confira a conexão.')
        onBusy(!!audio)
        setState('idle')
        return
      }
      const r = new MediaRecorder(stream)
      track.onended = () => {
        if (r.state === 'recording') r.stop()
      }
      recorder.current = r
      const parts: Blob[] = []
      let bytes = 0
      r.ondataavailable = (e) => {
        parts.push(e.data)
        bytes += e.data.size
        if (bytes > 3.75 * 1024 * 1024 && r.state === 'recording') {
          setLimitReached(true)
          r.stop()
        }
      }
      r.onstop = () => {
        endMeter.current()
        endMeter.current = () => {}
        r.stream.getTracks().forEach((t) => t.stop())
        recorder.current = null
        const type = r.mimeType.split(';')[0] || 'audio/webm'
        choose(
          new File(parts, 'relato.' + (type.includes('mp4') ? 'm4a' : type.split('/')[1]), { type }),
          Math.max(1, Math.round((performance.now() - started.current) / 1000)),
        )
        if (meterReady.current && !heard.current)
          setError('O volume ficou muito baixo. Ouça a gravação e confira o microfone antes de enviar.')
        onPhase('idle')
        setState('idle')
      }
      r.start(1000)
      started.current = performance.now()
      setSourceName(stream.getAudioTracks()[0]?.label || 'Microfone padrão')
      monitor(stream)
      onPhase('listening')
      setState('recording')
      setSeconds(0)
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      setError('Microfone indisponível. Confira a permissão ou anexe uma gravação.')
      onBusy(!!audio)
      setState('idle')
    }
  }
  async function send(submit = false) {
    if (!audio) return
    const form = new FormData()
    setCorrections([])
    form.set('audio', audio)
    if (focusName) form.set('focusName', focusName)
    setError('')
    onPhase('thinking')
    setState('sending')
    onBusy(true)
    try {
      const { text, corrections } = await request(form)
      if (!mounted.current) return
      onText(text, submit)
      setCorrections(corrections ?? [])
      onBusy(false)
      setLimitReached(false)
      setAudio(undefined)
      setUrl('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      onPhase('idle')
      setState('idle')
    }
  }
  if (mode === 'off') return <p>Transcrição indisponível. Você pode escrever abaixo.</p>
  return (
    <div>
      {pinned ? (
        <small title={match(inputs)?.label || preferred}>
          Microfone · <strong>{preferred}</strong>
          {missing && inputs.length > 0 ? ' · aguardando conexão' : ''}
        </small>
      ) : (
        (inputs.length > 0 || sourceName) && (
          <label>
            Microfone
            <select value={device} disabled={busy} onChange={(e) => setManual(e.target.value)}>
              <option value="">Padrão do sistema</option>
              {inputs.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Microfone ' + (i + 1)}
                </option>
              ))}
            </select>
          </label>
        )
      )}
      {recording && (
        <>
          <small>{sourceName}</small>
          <meter
            aria-label="Volume do microfone"
            className="block h-5 w-full mb-3"
            min={0}
            max={100}
            value={level}
          />
          {monitorError ? (
            <p role="alert">Não consegui medir o som. Faça um teste curto antes de continuar.</p>
          ) : (
            quiet && (
              <p role="alert">
                Não detectei som nos últimos 3 segundos. Confira se o microfone está no mudo ou pare e confira
                a conexão.
              </p>
            )
          )}
        </>
      )}
      <div className={styles.row}>
        <button
          type="button"
          className={styles.primary}
          disabled={busy && !recording}
          onClick={() => (recording ? recorder.current?.stop() : start())}
        >
          {recording ? (
            <>
              <Square size={17} />
              Parar · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </>
          ) : (
            <>
              <Mic size={19} />
              {state === 'permission' ? 'Aguardando permissão…' : 'Gravar áudio'}
            </>
          )}
        </button>
        <label className={styles.upload}>
          <Upload size={17} />
          Anexar áudio
          <input
            type="file"
            accept="audio/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) choose(file)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <small>
        Até 4 MB · {mode === 'local' ? 'Transcrição local' : mode === 'vertex' ? 'Transcrição pelo Vertex AI' : 'Transcrição pela OpenAI'} somente ao
        confirmar. A grafia usa o índice público da wiki{focusName ? ' e a ficha de ' + focusName : ''}.
      </small>
      {audio && limitReached && <small role="status">Gravação interrompida perto de 4 MB. Transcreva este trecho antes de continuar.</small>}
      {corrections.length > 0 && <small role="status">Grafias ajustadas · {corrections.join(' · ')}</small>}
      {audio && !recording && (
        <>
          <audio ref={playback} controls src={url} />
          <small>
            {duration > 0 && (
              <>
                Gravação de {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')} ·{' '}
              </>
            )}
            <a href={url} download={audio.name}>
              Baixar áudio
            </a>
          </small>
          <div className={styles.row}>
            {!captureOnly && (
              <button type="button" disabled={busy} className={styles.primary} onClick={() => send(true)}>
                Transcrever e enviar
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => send()}>
              <AudioLines size={18} />
              {state === 'sending' ? 'Transcrevendo…' : 'Transcrever áudio'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onBusy(false)
                setAudio(undefined)
                setUrl('')
              }}
            >
              Remover áudio
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
