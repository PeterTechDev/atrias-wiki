'use client'

import { useEffect, useRef, useState } from 'react'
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

// Shared with the loading placeholder so the form does not jump when Gizmo mounts.
export const gizmoStage = 'h-56 w-full md:h-[34rem] md:w-80 md:shrink-0'

/** Decorative companion for the sign-in form. The form keeps working when the model or WebGL is unavailable. */
export default function Gizmo({ mood }: { mood: GizmoMood }) {
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<Awaited<ReturnType<typeof createGizmoScene>> | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void import('./gizmoScene')
      .then(({ createGizmoScene }) => createGizmoScene(host.current!, () => setFailed(true)))
      .then(scene => {
        if (cancelled) { scene.dispose(); return }
        engine.current = scene
        setReady(true)
      })
      .catch(error => { if (!cancelled) { console.warn('Gizmo unavailable', error); setFailed(true) } })
    return () => { cancelled = true; engine.current?.dispose(); engine.current = null }
  }, [])

  useEffect(() => { if (ready) engine.current?.setMood(mood) }, [ready, mood])

  useEffect(() => {
    if (!ready) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    // The password value is never read: focus alone makes Gizmo cover his eyes.
    function follow() {
      const field = document.activeElement
      engine.current?.setCovering(field instanceof HTMLInputElement && field.name === 'password')
      if (field instanceof HTMLInputElement && field.name === 'email') engine.current?.lookAt(typingPoint(field))
      else engine.current?.lookAt(null)
    }
    function point(event: PointerEvent) {
      const field = document.activeElement
      if (calm.matches || (field instanceof HTMLInputElement && field.name === 'email')) return
      engine.current?.lookAt({ x: event.clientX, y: event.clientY })
    }
    // focusout fires before the next field is active, so read the focus on the following task.
    const settle = () => { setTimeout(follow) }
    document.addEventListener('focusin', follow)
    document.addEventListener('focusout', settle)
    document.addEventListener('input', follow)
    window.addEventListener('pointermove', point)
    follow()
    return () => {
      document.removeEventListener('focusin', follow)
      document.removeEventListener('focusout', settle)
      document.removeEventListener('input', follow)
      window.removeEventListener('pointermove', point)
    }
  }, [ready])

  return <div ref={host} aria-hidden="true" className={`${failed ? 'hidden' : gizmoStage} transition-opacity duration-500 motion-reduce:transition-none ${ready ? 'opacity-100' : 'opacity-0'}`} />
}
