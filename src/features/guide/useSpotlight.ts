import { useEffect, useState } from 'react'

export type TargetState = { status: 'idle' } | { status: 'searching' } | { status: 'found'; el: HTMLElement } | { status: 'missing' }

const selector = (t: string) => `[data-moo-target="${CSS.escape(t)}"]`

/**
 * Finds a `data-moo-target` element after navigation and data loading.
 * Gives up after `timeoutMs` so the walkthrough can fall back to explaining instead of breaking.
 */
export function useTarget(target: string | undefined, key: string, timeoutMs = 7000): TargetState {
  const [state, setState] = useState<TargetState>({ status: 'idle' })
  useEffect(() => {
    if (!target) {
      setState({ status: 'idle' })
      return
    }
    setState({ status: 'searching' })
    const started = Date.now()
    let timer = 0
    const look = () => {
      const el = document.querySelector<HTMLElement>(selector(target))
      if (el && el.getClientRects().length) return setState({ status: 'found', el })
      const waited = Date.now() - started
      // after the timeout Moo explains instead, but keeps watching so a slow screen still gets its spotlight
      if (waited > timeoutMs) setState((s) => (s.status === 'missing' ? s : { status: 'missing' }))
      if (waited < 30000) timer = window.setTimeout(look, waited > timeoutMs ? 600 : 200)
    }
    look()
    return () => clearTimeout(timer)
  }, [target, key, timeoutMs])
  return state
}

/** Scrolls a target into the area not covered by the guide panel. */
export function scrollTargetIntoView(el: HTMLElement, coveredBottom: number) {
  const reduced0 = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // first inside any scrolling container (e.g. a participant list), then the window
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced0 ? 'auto' : 'instant' })
  const r = el.getBoundingClientRect()
  const top = 96 // sticky headers
  const room = window.innerHeight - coveredBottom - top
  const desired = r.height < room ? top + (room - r.height) / 2 : top
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollBy({ top: r.top - desired, behavior: reduced ? 'auto' : 'smooth' })
}

/** Live rectangle of an element, tracked through scroll, resize and layout changes. */
export function useRect(el: HTMLElement | null) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (!el) {
      setRect(null)
      return
    }
    let raf = 0
    let last = ''
    const tick = () => {
      const r = el.getBoundingClientRect()
      const k = `${r.x | 0},${r.y | 0},${r.width | 0},${r.height | 0}`
      if (k !== last) {
        last = k
        setRect(r)
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [el])
  return rect
}
