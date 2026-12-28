'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, Maximize, Minimize } from 'lucide-react'
import { textEndX } from '@/lib/gizmoGaze'
import type { createGizmoScene, GizmoMood } from './gizmoScene'

let ruler: CanvasRenderingContext2D | null = null

function typingPoint(field: HTMLInputElement) {
  const box = field.getBoundingClientRect()
  const style = getComputedStyle(field)
  ruler ??= document.createElement('canvas').getContext('2d')
  if (ruler) ruler.font = style.font
  const width = ruler?.measureText(field.value).width ?? 0
  return { x: textEndX(box, parseFloat(style.paddingLeft), parseFloat(style.paddingRight), width), y: box.top + box.height / 2 }
}

const WALK_KEYS: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }

// Shared with the loading placeholder so the form does not jump when Gizmo mounts.
export const gizmoStage = 'order-first h-72 w-full min-w-0 rounded-xl border border-amber-200/20 bg-[#8d7a68] md:h-[30rem] md:flex-1'

const controlClass = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-slate-950/60 text-amber-100 hover:bg-slate-950/80 focus-visible:outline-2 focus-visible:outline-amber-300'

/** Companion and mini game beside the sign-in form. The form keeps working when the model or WebGL is unavailable. */
export default function Gizmo({ mood }: { mood: GizmoMood }) {
  const [failed, setFailed] = useState(false)
  const onFailure = useCallback(() => setFailed(true), [])
  // Unmount the scene so a lost context also releases input and fullscreen.
  return failed ? null : <GizmoStage mood={mood} onFailure={onFailure} />
}

function GizmoStage({ mood, onFailure }: { mood: GizmoMood; onFailure: () => void }) {
  const stage = useRef<HTMLDialogElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<Awaited<ReturnType<typeof createGizmoScene>> | null>(null)
  const held = useRef(new Map<string, number>())
  const [ready, setReady] = useState(false)
  const [expanded, setExpanded] = useState(false)
  // On a phone the keyboard scrolls the page, so his face stays pinned above the field in use.
  const [typing, setTyping] = useState(false)

  // The latest direction pressed wins while both are held.
  const walk = useCallback(() => { engine.current?.walk([...held.current.values()].at(-1) ?? 0) }, [])
  const hold = useCallback((key: string, direction: number) => { held.current.delete(key); held.current.set(key, direction); walk() }, [walk])
  const release = useCallback((key?: string) => { if (key) held.current.delete(key); else held.current.clear(); walk() }, [walk])

  useEffect(() => {
    let cancelled = false
    void import('./gizmoScene')
      .then(({ createGizmoScene }) => createGizmoScene(host.current!, () => { if (!cancelled) onFailure() }))
      .then(scene => {
        if (cancelled) { scene.dispose(); return }
        engine.current = scene
        setReady(true)
      })
      .catch(error => { if (!cancelled) { console.warn('Gizmo unavailable', error); onFailure() } })
    return () => { cancelled = true; engine.current?.dispose(); engine.current = null }
  }, [onFailure])

  useEffect(() => { if (ready) engine.current?.setMood(mood) }, [ready, mood])

  useEffect(() => {
    if (!ready) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    // The password value is never read: focus alone makes Gizmo cover his eyes.
    function follow() {
      const field = document.activeElement
      if (field instanceof HTMLInputElement) release()
      setTyping(field instanceof HTMLInputElement)
      engine.current?.attend(field instanceof HTMLInputElement ? field.name === 'password' ? 'password' : 'text' : null)
      if (field instanceof HTMLInputElement && field.name === 'email') engine.current?.lookAt(typingPoint(field))
      else engine.current?.lookAt(null)
    }
    function point(event: PointerEvent) {
      const field = document.activeElement
      if (calm.matches || (field instanceof HTMLInputElement && field.name === 'email')) return
      engine.current?.lookAt({ x: event.clientX, y: event.clientY })
    }
    // Keys belong to Gizmo only when no field, button or link is using them.
    function keyDown(event: KeyboardEvent) {
      if (event.target !== document.body && event.target !== host.current) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) engine.current?.jump() }
      else if (event.code in WALK_KEYS) { event.preventDefault(); if (!event.repeat) hold(event.code, WALK_KEYS[event.code]) }
    }
    const keyUp = (event: KeyboardEvent) => { if (event.code === 'Space') engine.current?.letGoJump(); if (held.current.has(event.code)) release(event.code) }
    const letGo = () => release()
    // focusout fires before the next field is active, so read the focus on the following task.
    const settle = () => { setTimeout(follow) }
    document.addEventListener('focusin', follow)
    document.addEventListener('focusout', settle)
    document.addEventListener('input', follow)
    window.addEventListener('pointermove', point)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', letGo)
    follow()
    return () => {
      document.removeEventListener('focusin', follow)
      document.removeEventListener('focusout', settle)
      document.removeEventListener('input', follow)
      window.removeEventListener('pointermove', point)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', letGo)
    }
  }, [ready, hold, release])

  const show = useCallback((full: boolean) => {
    const view = stage.current
    if (!view) return
    view.close()
    if (full) view.showModal()
    else view.show()
    release()
    setExpanded(full)
    engine.current?.setExpanded(full)
    // Space must reach Gizmo, not the button that opened this view.
    host.current?.focus({ preventScroll: true })
  }, [release])

  async function toggle() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      show(false)
      return
    }
    // iPhones cannot put a page in browser full screen; there the game still fills the window.
    await document.documentElement.requestFullscreen?.().catch(() => {})
    show(true)
  }

  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Escape leaves browser full screen without telling the dialog.
    const left = () => { if (!document.fullscreenElement) show(false) }
    document.addEventListener('fullscreenchange', left)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('fullscreenchange', left)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [expanded, show])

  const steer = (key: string, direction: number) => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => { event.currentTarget.setPointerCapture(event.pointerId); hold(key, direction) },
    onLostPointerCapture: () => release(key),
  })

  return <dialog ref={stage} open role={expanded ? 'dialog' : 'region'} aria-modal={expanded || undefined} aria-label="Gizmo na escrivaninha"
    onCancel={event => { event.preventDefault(); if (expanded) void toggle() }}
    className={`overflow-hidden p-0 text-amber-50 ${expanded ? 'fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-[#8d7a68]' : `m-0 max-w-none ${typing ? 'sticky top-2 z-40 md:relative md:top-0 md:z-auto' : 'relative'} ${gizmoStage}`}`}>
    <div ref={host} tabIndex={-1} role="img" aria-label="Gizmo, o autômato, sobre uma escrivaninha junto à janela com neve" onClick={() => engine.current?.jump()}
      className={`absolute inset-0 select-none outline-none transition-opacity duration-500 motion-reduce:transition-none ${expanded ? 'touch-none' : 'touch-manipulation'} ${ready ? 'opacity-100' : 'opacity-0'}`} />
    {ready && <>
      <button type="button" onClick={() => void toggle()} aria-label={expanded ? 'Sair da tela cheia' : 'Jogar em tela cheia'} className={`${controlClass} absolute right-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))]`}>
        {expanded ? <Minimize size={20} aria-hidden="true" /> : <Maximize size={20} aria-hidden="true" />}
      </button>
      {!typing && <p className="pointer-events-none absolute inset-x-3 bottom-3 text-center text-xs text-amber-50/85 [text-shadow:0_1px_4px_#1c0f0a,0_0_2px_#1c0f0a] pointer-coarse:hidden">← → andar · Espaço pular · Espaço no ar: botas-foguete</p>}
      <div className={`pointer-events-none absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] hidden touch-none select-none justify-between ${typing ? '' : 'pointer-coarse:flex'}`}>
        <div className="pointer-events-auto flex gap-2">
          <button type="button" tabIndex={-1} aria-label="Andar para a esquerda" className={controlClass} {...steer('touch-left', -1)}><ArrowLeft size={22} aria-hidden="true" /></button>
          <button type="button" tabIndex={-1} aria-label="Andar para a direita" className={controlClass} {...steer('touch-right', 1)}><ArrowRight size={22} aria-hidden="true" /></button>
        </div>
        <button type="button" tabIndex={-1} aria-label="Pular; no ar, ligar as botas-foguete" className={`${controlClass} pointer-events-auto`} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); engine.current?.jump() }} onLostPointerCapture={() => engine.current?.letGoJump()}><ArrowUp size={22} aria-hidden="true" /></button>
      </div>
    </>}
  </dialog>
}
