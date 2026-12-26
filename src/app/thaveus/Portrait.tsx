import { Feather, Volume2, Square, AudioLines, Mic, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Narrator } from '@/lib/thaveus'
import styles from './page.module.css'

type Pose = 'idle' | 'listening' | 'thinking' | 'speaking'
const states = {
  idle: ['À disposição', Feather],
  listening: ['Ouvindo', Mic],
  thinking: ['Pensando', Sparkles],
  speaking: ['Falando', AudioLines],
} as const
export const greeting = 'Que novidades trazes aos arquivos de Átrias?'

export function useSpeech() {
  const [speaking, setSpeaking] = useState(false)
  const [warning, setWarning] = useState('')
  const player = useRef<HTMLAudioElement | null>(null)
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const stop = useCallback(() => {
    if (player.current) {
      player.current.pause()
      player.current = null
    }
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis.cancel()
    }
    setSpeaking(false)
    setWarning('')
  }, [])
  useEffect(
    () => () => {
      stop()
    },
    [stop],
  )
  function play(mode: Narrator, text: string, src?: string | string[] | null) {
    stop()
    if (mode === 'off') return
    if (mode === 'elevenlabs' || mode === 'windows') {
      if (!src) {
        setWarning('Não consegui gerar a voz. O texto está disponível.')
        return
      }
      const clips = Array.isArray(src) ? src : [src]
      let position = 0
      const audio = new Audio(clips[0])
      player.current = audio
      audio.onplaying = () => {
        if (player.current === audio) setSpeaking(true)
      }
      audio.onended = () => {
        if (player.current !== audio) return
        if (++position >= clips.length) return stop()
        audio.src = clips[position]
        audio.play().catch(failed)
      }
      function failed() {
        if (player.current === audio) {
          stop()
          setWarning('Toque em Ouvir para reproduzir a resposta.')
        }
      }
      audio.onerror = failed
      audio.play().catch(failed)
      return
    }
    if (!window.speechSynthesis) {
      setWarning('Este navegador não oferece leitura em voz alta.')
      return
    }
    const synth = window.speechSynthesis
    const phrase = new SpeechSynthesisUtterance(text)
    phrase.lang = 'pt-BR'
    phrase.rate = 0.95
    const voices = synth.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase() === 'pt-br')
    phrase.voice =
      voices.find((v) => v.localService && /daniel|antonio/i.test(v.name)) ||
      voices.find((v) => v.localService) ||
      voices[0] ||
      null
    utterance.current = phrase
    let started = false
    phrase.onstart = () => {
      started = true
      if (utterance.current === phrase) setSpeaking(true)
    }
    phrase.onend = () => {
      if (utterance.current === phrase) {
        stop()
        if (!started) setWarning('O navegador não iniciou a fala. Escolha outra voz.')
      }
    }
    phrase.onerror = () => {
      if (utterance.current === phrase) {
        stop()
        setWarning('Não consegui falar. Confira as vozes do navegador.')
      }
    }
    synth.speak(phrase)
  }
  return { stop, play, warning, speaking }
}

export function Portrait({
  pose = 'idle',
  line = greeting,
  toggle,
  warning,
}: {
  pose?: Pose
  line?: string
  toggle?: () => void
  warning?: string
}) {
  const [label, Icon] = states[pose]
  return (
    <aside className={styles.portrait} data-pose={pose}>
      <div className={styles.frame}>
        <div className={styles.scene} role="img" aria-label={'Thaveus Aeliorist · ' + label}>
          {(['idle', 'listening', 'thinking', 'speaking'] as const).map((p, i) => (
            <span
              key={p}
              style={{
                backgroundPosition: (i % 2 ? '100%' : '0%') + ' ' + (i >= 2 ? '100%' : '0%'),
                opacity: pose === p ? 1 : 0,
              }}
            />
          ))}
        </div>
        <div className={styles.motes} aria-hidden="true" />
      </div>
      <div className={styles.identity}>
        <div className={styles.mast}>O escriba de Átrias</div>
        <h1>Thaveus Aeliorist</h1>
        <div className={styles.presence}>
          <span aria-live="polite">
            <Icon size={16} />
            {label}
          </span>
          {pose !== 'idle' && (
            <span className={styles.wave} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
          {toggle && (
            <button type="button" onClick={toggle}>
              {pose === 'speaking' ? (
                <>
                  <Square size={13} />
                  Parar voz
                </>
              ) : (
                <>
                  <Volume2 size={16} />
                  Ouvir
                </>
              )}
            </button>
          )}
        </div>
        <p className={styles.quote}>“{line}”</p>
        {warning && (
          <div aria-live="polite" className={styles.notice}>
            {warning}
          </div>
        )}
      </div>
    </aside>
  )
}
