import { useSyncExternalStore } from 'react'

/**
 * Lightweight tour state shared by the judge page and the lazily loaded guide overlay.
 * Persisted in localStorage so progress survives route changes and reloads.
 * Holds no application data and no permissions.
 */
export type GuideMode = 'off' | 'welcome' | 'tour' | 'explore' | 'complete'

export type TourState = {
  /** Whether the guide experience is active on this device (set by visiting /demo/judge). */
  active: boolean
  mode: GuideMode
  stage: number
  step: number
  completed: number[]
  /** Interactions the judge has performed, keyed "stage:step". */
  done: string[]
  /** Package the story follows (judge can pick another in stage 2). */
  packageId: string
  /** Launcher-only state: the full guide is tucked away. */
  minimised: boolean
}

const KEY = 'mc-moo-tour-v1'
export const DEFAULT_PACKAGE = 'MC-PKG-008912'
const INITIAL: TourState = { active: false, mode: 'off', stage: 0, step: 0, completed: [], done: [], packageId: DEFAULT_PACKAGE, minimised: false }

function load(): TourState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return INITIAL
    const v = JSON.parse(raw) as Partial<TourState>
    return { ...INITIAL, ...v, completed: Array.isArray(v.completed) ? v.completed : [], done: Array.isArray(v.done) ? v.done : [] }
  } catch {
    return INITIAL
  }
}

let state: TourState = typeof window === 'undefined' ? INITIAL : load()
const listeners = new Set<() => void>()

export const tour = {
  get: () => state,
  set(patch: Partial<TourState> | ((s: TourState) => Partial<TourState>)) {
    const p = typeof patch === 'function' ? patch(state) : patch
    state = { ...state, ...p }
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* storage unavailable: keep in memory */
    }
    listeners.forEach((l) => l())
  },
  /** Clears all tour progress but keeps the guide active. */
  reset() {
    tour.set({ ...INITIAL, active: true, mode: 'welcome' })
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

if (typeof window !== 'undefined') {
  // keep tabs in sync
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load()
      listeners.forEach((l) => l())
    }
  })
}

export function useTour<T>(select: (s: TourState) => T): T {
  return useSyncExternalStore(tour.subscribe, () => select(state), () => select(INITIAL))
}
