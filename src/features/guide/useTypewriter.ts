import { useEffect, useState } from 'react'

/** Reveals text progressively. Instant with reduced motion. `finish()` completes it immediately. */
export function useTypewriter(text: string, cps = 55) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [n, setN] = useState(reduced ? text.length : 0)
  useEffect(() => {
    if (reduced) return setN(text.length)
    setN(0)
    const started = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const next = Math.min(text.length, Math.floor(((now - started) / 1000) * cps))
      setN(next)
      if (next < text.length) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [text, cps, reduced])
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) }
}
