import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { IconAlert, IconCheck, IconChevron, IconClose } from '../../components/Icons'
import { api } from '../../services/api'
import { clearAllLocalData } from '../../services/db'
import { onGuide, sendGuideCommand } from './events'
import { MooHeadSvg } from './moo/MooFallback'
import { Moo } from './moo/Moo'
import { DEFAULT_PACKAGE, tour, useTour, type TourState } from './store'
import { STAGES, suggestionFor, TOTAL_STAGES, WELCOME, type MooMood, type TourStep } from './tour'
import { scrollTargetIntoView, useRect, useTarget } from './useSpotlight'
import { useTypewriter } from './useTypewriter'
import './guide.css'

const spring = { type: 'spring', stiffness: 140, damping: 18, mass: 0.9 } as const

function useMedia(q: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(q).matches,
    () => false,
  )
}

/** Route of a step: its own, or the nearest earlier one in the story. */
function effectiveRoute(stage: number, step: number, packageId: string) {
  for (let s = stage; s >= 0; s--) {
    const steps = STAGES[s].steps
    for (let i = s === stage ? step : steps.length - 1; i >= 0; i--) {
      const r = steps[i].route
      if (r) return r({ packageId })
    }
  }
  return '/app/network'
}

const pad = (n: number) => String(n).padStart(2, '0')

export default function GuideOverlay() {
  const s = useTour((x) => x)
  const nav = useNavigate()
  const loc = useLocation()
  const qc = useQueryClient()
  const mobile = useMedia('(max-width: 719px)')
  const [flash, setFlash] = useState<MooMood | null>(null)
  const [dockMood, setDockMood] = useState<MooMood>('entering')
  const flashTimer = useRef(0)

  const react = useCallback((m: MooMood, ms = 1900) => {
    setFlash(m)
    clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(null), ms)
  }, [])

  const go = useCallback(
    (to: string) => {
      const [path, search = ''] = to.split('?')
      if (loc.pathname !== path || (search && loc.search !== `?${search}`)) nav(to)
    },
    [loc.pathname, loc.search, nav],
  )

  /** Moves the tour. Forward moves only open routes a step declares; backward/jump moves restore the step's page. */
  const moveTo = useCallback(
    (stage: number, step: number, opts: { restore?: boolean; patch?: Partial<TourState> } = {}) => {
      const st = STAGES[stage].steps[step]
      tour.set({ mode: 'tour', stage, step, minimised: false, ...opts.patch })
      const pkg = opts.patch?.packageId ?? tour.get().packageId
      if (st.route) go(st.route({ packageId: pkg }))
      else if (opts.restore) go(effectiveRoute(stage, step, pkg))
    },
    [go],
  )

  const api$ = useMemo(
    () => ({
      start: () => moveTo(0, 0, { restore: true, patch: { completed: [], done: [], packageId: DEFAULT_PACKAGE } }),
      resume: () => moveTo(tour.get().stage, tour.get().step, { restore: true }),
      jump: (stage: number, step = 0) => moveTo(stage, step, { restore: true }),
      next: () => {
        const { stage, step, completed } = tour.get()
        if (step < STAGES[stage].steps.length - 1) return moveTo(stage, step + 1)
        const done = [...new Set([...completed, stage])]
        if (stage < TOTAL_STAGES - 1) return moveTo(stage + 1, 0, { patch: { completed: done } })
        tour.set({ mode: 'complete', completed: done })
      },
      prev: () => {
        const { stage, step } = tour.get()
        if (step > 0) return moveTo(stage, step - 1, { restore: true })
        if (stage > 0) moveTo(stage - 1, STAGES[stage - 1].steps.length - 1, { restore: true })
      },
      skipStage: () => {
        const { stage } = tour.get()
        if (stage < TOTAL_STAGES - 1) moveTo(stage + 1, 0, { restore: true })
        else tour.set({ mode: 'complete' })
      },
      end: () => tour.set({ mode: 'explore', minimised: false }),
      later: () => tour.set({ mode: 'explore', minimised: false }),
      minimise: () => tour.set({ minimised: true }),
      restore: () => tour.set({ minimised: false }),
      welcome: () => tour.set({ mode: 'welcome', minimised: false }),
      reset: async () => {
        tour.reset()
        await Promise.all([clearAllLocalData(), api.resetDemo?.()])
        qc.clear()
        nav('/demo/judge')
      },
    }),
    [moveTo, nav, qc],
  )

  const view =
    s.mode === 'off' ? null : s.mode === 'welcome' ? (
      <Welcome key="welcome" s={s} a={api$} mobile={mobile} onMood={setDockMood} />
    ) : s.mode === 'complete' ? (
      <Complete key="complete" a={api$} nav={nav} />
    ) : s.mode === 'tour' && !s.minimised ? (
      <Tour key="tour" s={s} a={api$} mobile={mobile} flash={flash} react={react} onMood={setDockMood} />
    ) : (
      <Launcher key="launcher" s={s} a={api$} path={loc.pathname} />
    )
  // One character instance stays mounted from welcome through the tour, so Moo does not
  // re-enter (or create a second WebGL context) when the mode changes.
  const dock = s.mode === 'welcome' || (s.mode === 'tour' && !s.minimised)
  const size = mobile ? (s.mode === 'welcome' ? 140 : 112) : s.mode === 'welcome' ? 280 : 230
  return (
    <>
      <AnimatePresence>{dock && <MooDock key="dock" mood={dockMood} size={size} className={mobile ? 'moo-dock--sheet' : ''} />}</AnimatePresence>
      <AnimatePresence>{view}</AnimatePresence>
    </>
  )
}

type Actions = {
  start: () => void
  resume: () => void
  jump: (stage: number, step?: number) => void
  next: () => void
  prev: () => void
  skipStage: () => void
  end: () => void
  later: () => void
  minimise: () => void
  restore: () => void
  welcome: () => void
  reset: () => Promise<void>
}

/* ---------- character dock ---------- */

function MooDock({ mood, size, className = '' }: { mood: MooMood; size: number; className?: string }) {
  return (
    <motion.div
      className={`moo-dock ${className}`}
      role="complementary"
      aria-label="MOO character"
      style={{ width: size, height: size }}
      initial={{ y: size * 1.25, opacity: 0 }}
      animate={{ y: 0, opacity: 1, width: size, height: size }}
      exit={{ y: size * 1.3, opacity: 0, transition: { duration: 0.45, ease: [0.65, 0, 0.35, 1] } }}
      transition={spring}
    >
      <Moo mood={mood} />
    </motion.div>
  )
}

function Typed({ text, className }: { text: string; className?: string }) {
  const t = useTypewriter(text)
  return (
    <>
      <p className={className} aria-hidden="true" onClick={t.finish}>
        {t.shown}
        {!t.done && <span className="moo-caret" />}
      </p>
      <p className="visually-hidden" aria-live="polite">
        {text}
      </p>
    </>
  )
}

/* ---------- welcome ---------- */

function Welcome({ s, a, mobile, onMood }: { s: TourState; a: Actions; mobile: boolean; onMood: (m: MooMood) => void }) {
  const [phase, setPhase] = useState<'entering' | 'greeting'>('entering')
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [typed, setTyped] = useState(reduced)
  const primary = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLElement>(null)
  useSheetHeight(bubble, mobile)
  useEffect(() => onMood(phase), [phase, onMood])
  const hasProgress = s.stage > 0 || s.step > 0 || s.completed.length > 0
  useEffect(() => {
    const t1 = setTimeout(() => setPhase('greeting'), 900)
    const t2 = setTimeout(() => setTyped(true), reduced ? 0 : 900 + WELCOME.length * 18)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [reduced])
  useEffect(() => {
    if (typed) primary.current?.focus({ preventScroll: true })
  }, [typed])

  return (
    <motion.div className={`moo-layer moo-layer--welcome ${mobile ? 'is-mobile' : ''}`} exit={{ opacity: 0, transition: { delay: 0.3, duration: 0.2 } }}>
      <motion.section
        ref={bubble}
        className="moo-bubble moo-bubble--welcome"
        role="dialog"
        aria-labelledby="moo-welcome-title"
        initial={{ opacity: 0, y: 16, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ ...spring, delay: 0.75 }}
      >
        <p className="moo-kicker" id="moo-welcome-title">
          Moo · Your Milk Chain guide
        </p>
        <Typed text={WELCOME} className="moo-say" />
        <AnimatePresence>
          {typed && (
            <motion.div className="moo-welcome-actions" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <p className="moo-together">Let’s explore Milk Chain together.</p>
              <div className="moo-btns">
                <button ref={primary} className="moo-btn moo-btn--primary" onClick={hasProgress ? a.resume : a.start}>
                  {hasProgress ? `Resume tour · Stage ${pad(s.stage + 1)}` : 'Take the Guided Tour'}
                </button>
                <button className="moo-btn" onClick={a.later}>
                  Let Me Explore
                </button>
              </div>
              <div className="moo-btns moo-btns--quiet">
                {hasProgress && (
                  <button className="moo-link" onClick={a.start}>
                    Start from the beginning
                  </button>
                )}
                <button className="moo-link" onClick={a.later}>
                  Maybe Later
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {!typed && (
          <button className="moo-link moo-skip-typing" onClick={() => setTyped(true)}>
            Skip intro
          </button>
        )}
      </motion.section>
    </motion.div>
  )
}

/* ---------- guided tour ---------- */

function Tour({ s, a, mobile, flash, react, onMood }: { s: TourState; a: Actions; mobile: boolean; flash: MooMood | null; react: (m: MooMood, ms?: number) => void; onMood: (m: MooMood) => void }) {
  const stage = STAGES[s.stage]
  const step: TourStep = stage.steps[s.step]
  const key = `${s.stage}:${s.step}`
  const done = s.done.includes(key)
  const target = useTarget(step.target, key)
  const el = target.status === 'found' ? target.el : null
  const rect = useRect(el)
  const [showList, setShowList] = useState(false)
  const sheet = useRef<HTMLElement>(null)
  const scrolledFor = useRef('')

  // wait for the judge's interaction, then react
  useEffect(() => {
    const aw = step.await
    if (!aw || done) return
    return onGuide(aw.event, (d) => {
      if (aw.match && !aw.match(d)) return
      const patch: Partial<TourState> = { done: [...tour.get().done, key] }
      if (aw.event === 'package-selected' && typeof d?.packageId === 'string') patch.packageId = d.packageId
      tour.set(patch)
      react('celebrating', aw.event === 'counterfeit-simulated' ? 0 : 1900)
    })
  }, [step, done, key, react])

  // counterfeit detection keeps Moo concerned rather than celebrating
  const mood: MooMood = flash && !(step.await?.event === 'counterfeit-simulated') ? flash : target.status === 'searching' ? 'thinking' : done && step.await?.event === 'counterfeit-simulated' ? 'concerned' : step.mood

  useEffect(() => onMood(mood), [mood, onMood])
  useSheetHeight(sheet, mobile)

  // scroll the target into the uncovered area once per step
  useEffect(() => {
    // only the element for *this* step: right after a step change the previous target can still be in state
    if (!el || el.dataset.mooTarget !== step.target || scrolledFor.current === key) return
    scrolledFor.current = key
    // after the router's own scroll restoration for the new page has run
    const t = setTimeout(() => scrollTargetIntoView(el, coveredBy(sheet.current, el)), 120)
    return () => clearTimeout(t)
  }, [el, key, step.target])

  // bring a result that appears after the interaction into view
  useEffect(() => {
    if (!done || !step.revealOnAck) return
    const t = setTimeout(() => {
      const r = document.querySelector<HTMLElement>(`[data-moo-target="${step.revealOnAck}"]`)
      if (r) scrollTargetIntoView(r, coveredBy(sheet.current, r))
    }, 450)
    return () => clearTimeout(t)
  }, [done, step.revealOnAck])


  const mid = useMedia('(max-width: 1100px)')
  const isLast = s.stage === TOTAL_STAGES - 1 && s.step === stage.steps.length - 1
  const atStart = s.stage === 0 && s.step === 0

  return (
    <motion.div className={`moo-layer ${mobile ? 'is-mobile' : ''}`} style={mobile ? { bottom: bottomOffset() } : undefined} exit={{ opacity: 0, transition: { delay: 0.3, duration: 0.2 } }}>
      {rect && <Spotlight rect={rect} />}
      <motion.section
        ref={sheet}
        className="moo-panel"
        aria-label="Moo’s guided tour"
        // desktop: plain numeric offset (CSS variables through motion styles lose zero values)
        style={mobile ? undefined : { bottom: (mid ? 220 : 24) + bottomOffset() }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring, delay: 0.15 }}
      >
        <header className="moo-panel__head">
          <button className="moo-progress" onClick={() => setShowList((v) => !v)} aria-expanded={showList} aria-controls="moo-stages">
            <span className="moo-kicker">Moo’s Milk Chain tour</span>
            <span className="moo-progress__count">
              Stage {pad(s.stage + 1)} of {pad(TOTAL_STAGES)}
            </span>
            <IconChevron width={16} height={16} className={showList ? 'is-up' : ''} />
          </button>
          <div className="moo-panel__tools">
            <button className="moo-icon" onClick={a.minimise} aria-label="Minimise guide">
              <span aria-hidden="true">–</span>
            </button>
            <button className="moo-icon" onClick={a.end} aria-label="End tour">
              <IconClose width={16} height={16} />
            </button>
          </div>
        </header>
        <div className="moo-bar" aria-hidden="true">
          {STAGES.map((st, i) => (
            <span key={st.id} className={i < s.stage || s.completed.includes(i) ? 'is-done' : i === s.stage ? 'is-now' : ''} />
          ))}
        </div>

        <AnimatePresence initial={false}>
          {showList && (
            <motion.ol id="moo-stages" className="moo-stages" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              {STAGES.map((st, i) => {
                const reachable = s.completed.includes(i) || i <= s.stage
                return (
                  <li key={st.id}>
                    <button
                      className={`moo-stage ${i === s.stage ? 'is-now' : ''}`}
                      disabled={!reachable}
                      onClick={() => {
                        setShowList(false)
                        a.jump(i)
                      }}
                    >
                      <span className="mono">{pad(i + 1)}</span>
                      {st.title}
                      {s.completed.includes(i) && <IconCheck width={14} height={14} />}
                    </button>
                  </li>
                )
              })}
            </motion.ol>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          <motion.div key={key} className="moo-step" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.3 }}>
            <p className="moo-stage-title">
              <span className="mono">{pad(s.stage + 1)}</span> {stage.title} · {step.title}
            </p>
            <Typed text={step.say} className="moo-say" />
            {step.callout && <p className="moo-callout">{step.callout}</p>}
            {target.status === 'missing' && (
              <p className="moo-note" role="status">
                I can’t see this part on screen right now, so here’s the short version: {step.fallback ?? step.say}
              </p>
            )}
            {step.await && !done && <p className="moo-hint">Try it: {step.await.hint}</p>}
            {step.await && done && (
              <motion.p className={`moo-ack ${step.await.tone === 'warn' ? 'moo-ack--warn' : ''}`} role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
                {step.await.tone === 'warn' ? <IconAlert width={16} height={16} /> : <IconCheck width={16} height={16} />} {step.await.ack}
              </motion.p>
            )}
            {step.action && !done && (
              <button className="moo-btn moo-btn--sun" onClick={() => sendGuideCommand(step.action!.command)}>
                {step.action.label}
              </button>
            )}
          </motion.div>
        </AnimatePresence>

        <footer className="moo-panel__foot">
          <button className="moo-btn" onClick={a.prev} disabled={atStart}>
            Previous
          </button>
          <button className="moo-link" onClick={a.skipStage}>
            Skip stage
          </button>
          <button className="moo-btn moo-btn--primary" onClick={a.next}>
            {isLast ? 'Finish tour' : 'Continue'}
          </button>
        </footer>
      </motion.section>
    </motion.div>
  )
}

/**
 * Publishes the panel height as CSS variables: on mobile so Moo can sit on the sheet's top edge,
 * everywhere so page content can scroll clear of the guide.
 */
function useSheetHeight(ref: React.RefObject<HTMLElement | null>, mobile: boolean) {
  useEffect(() => {
    const el = ref.current
    const root = document.documentElement
    if (!el) return
    const apply = () => {
      if (mobile) {
        root.style.setProperty('--moo-sheet-h', `${el.offsetHeight}px`)
        root.style.setProperty('--moo-tabs', `${bottomOffset()}px`)
      }
      // room at the end of the page so any target can scroll clear of the guide (desktop too)
      root.style.setProperty('--moo-reserve', `${el.offsetHeight + 48}px`)
      root.classList.add('moo-reserve')
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.classList.remove('moo-reserve')
      for (const v of ['--moo-sheet-h', '--moo-tabs', '--moo-reserve']) root.style.removeProperty(v)
    }
  }, [ref, mobile])
}

/** Height at the bottom of the viewport hidden by the guide panel, if it overlaps the target horizontally. */
function coveredBy(panel: HTMLElement | null, target: HTMLElement) {
  if (!panel) return 0
  const p = panel.getBoundingClientRect()
  const t = target.getBoundingClientRect()
  return t.right > p.left && t.left < p.right ? Math.max(0, window.innerHeight - p.top + 12) : 0
}

function bottomOffset() {
  // keep clear of the consumer app's bottom tab bar
  const tabs = document.querySelector<HTMLElement>('.cx__tabs')
  return tabs ? tabs.offsetHeight : 0
}

function Spotlight({ rect }: { rect: DOMRect }) {
  const p = 8
  return (
    <motion.div
      className="moo-spot"
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, left: rect.left - p, top: rect.top - p, width: rect.width + p * 2, height: rect.height + p * 2 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    />
  )
}

/* ---------- launcher ---------- */

function Launcher({ s, a, path }: { s: TourState; a: Actions; path: string }) {
  const [open, setOpen] = useState(false)
  const sug = suggestionFor(path)
  const inTour = s.mode === 'tour'
  const hasProgress = s.stage > 0 || s.step > 0 || s.completed.length > 0
  useEffect(() => setOpen(false), [path])

  return (
    <motion.div className="moo-launch" style={{ bottom: 16 + bottomOffset() }} exit={{ opacity: 0, y: 40, transition: { duration: 0.25 } }}>
      <AnimatePresence>
        {open && (
          <motion.section className="moo-pop" aria-label="Moo suggestions" initial={{ opacity: 0, y: 16, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.96 }} transition={spring}>
            <div className="moo-pop__moo">
              <Moo mood="greeting" />
            </div>
            <div className="moo-pop__body">
              <p className="moo-kicker">Moo</p>
              <p className="moo-say">{inTour ? `We paused at stage ${pad(s.stage + 1)}: ${STAGES[s.stage].title}.` : sug ? sug.text : 'Need a hand? I can walk you through Milk Chain from farm to investigation.'}</p>
              <div className="moo-btns moo-btns--stack">
                {inTour ? (
                  <button className="moo-btn moo-btn--primary" onClick={a.restore}>
                    Continue the tour
                  </button>
                ) : (
                  sug && (
                    <button className="moo-btn moo-btn--primary" onClick={() => a.jump(sug.stage, sug.step ?? 0)}>
                      Show me
                    </button>
                  )
                )}
                {!inTour && hasProgress && (
                  <button className="moo-btn" onClick={a.resume}>
                    Resume tour · Stage {pad(s.stage + 1)}
                  </button>
                )}
                <button className="moo-btn" onClick={a.start}>
                  {hasProgress || inTour ? 'Restart tour' : 'Take the guided tour'}
                </button>
                <div className="moo-btns">
                  <button className="moo-link" onClick={a.welcome}>
                    Meet Moo again
                  </button>
                  <button className="moo-link" onClick={a.reset}>
                    Reset demo
                  </button>
                </div>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      <motion.button
        className="moo-launch__btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'Close Moo' : 'Ask Moo, your Milk Chain guide'}
        initial={{ y: 90, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={spring}
        whileHover={{ y: -3 }}
      >
        <MooHeadSvg mood={open ? 'greeting' : 'idle'} className="moo-launch__head" />
        <span className="moo-launch__label">{open ? 'Close' : 'Ask Moo'}</span>
      </motion.button>
    </motion.div>
  )
}

/* ---------- ending ---------- */

const OUTCOMES = [
  { t: 'Consumer transparency', d: 'Verify the recorded identity and history of dairy products.' },
  { t: 'Counterfeit detection', d: 'Identify suspicious package identities and downstream distribution anomalies.' },
  { t: 'Investigation intelligence', d: 'Turn disconnected signals into actionable investigation evidence.' },
]

function Complete({ a, nav }: { a: Actions; nav: (to: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [])
  return (
    <motion.div className="moo-end" role="dialog" aria-modal="true" aria-labelledby="moo-end-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="moo-end__card" initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
        <div className="moo-end__moo">
          <MooDock mood="celebrating" size={200} />
        </div>
        <p className="moo-kicker">Tour complete</p>
        <h2 id="moo-end-title" className="moo-end__title">
          You’ve completed the Milk Chain journey!
        </h2>
        <Typed text="And that’s how Milk Chain connects consumers, dairy supply chains and food-safety investigators." className="moo-say" />
        <p className="moo-end__tag">Know your milk. Trace every link. Help protect consumers.</p>
        <ul className="moo-outcomes">
          {OUTCOMES.map((o, i) => (
            <motion.li key={o.t} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.12 }}>
              <strong>{o.t}</strong>
              <span>{o.d}</span>
            </motion.li>
          ))}
        </ul>
        <div className="moo-btns">
          <button
            ref={ref}
            className="moo-btn moo-btn--primary"
            onClick={() => {
              a.end()
              nav('/app/overview')
            }}
          >
            Explore Milk Chain
          </button>
          <button className="moo-btn" onClick={a.start}>
            Restart Tour
          </button>
          <button className="moo-btn" onClick={a.welcome}>
            Meet MOO Again
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
