import type { Transition, Variants } from 'framer-motion'

/** Shared easing curves. Keep in sync with --ease-* in tokens.css. */
export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
}

export const duration = {
  fast: 0.35,
  base: 0.55,
  section: 0.9,
}

export const spring: Transition = { type: 'spring', stiffness: 320, damping: 30, mass: 0.8 }

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: duration.section, ease: ease.out } },
}

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: duration.base, ease: ease.out } },
}

export const stagger = (gap = 0.08, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
})

/** Props for a scroll-triggered reveal that plays once. */
export const inView = {
  initial: 'hidden',
  whileInView: 'show',
  viewport: { once: true, amount: 0.15 },
} as const
