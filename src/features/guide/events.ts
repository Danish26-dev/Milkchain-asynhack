/**
 * Tiny event bus between application screens and MOO.
 * App components only *emit* (no dependency on the guide bundle). The guide only *listens*.
 * Commands flow the other way, e.g. the guide asking the complaint form to fill a sample.
 */
export type GuideEvent =
  | 'processor-selected'
  | 'participant-selected'
  | 'package-selected'
  | 'journey-stage-expanded'
  | 'counterfeit-simulated'
  | 'complaint-submitted'
  | 'case-correlated'

export type GuideCommand = 'fill-complaint' | 'run-counterfeit-simulation' | 'replay-correlation'

export function emitGuide(event: GuideEvent, detail?: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent(`moo:${event}`, { detail }))
}

export function onGuide(event: GuideEvent, fn: (detail: Record<string, unknown> | undefined) => void) {
  const h = (e: Event) => fn((e as CustomEvent).detail)
  window.addEventListener(`moo:${event}`, h)
  return () => window.removeEventListener(`moo:${event}`, h)
}

export function sendGuideCommand(cmd: GuideCommand) {
  window.dispatchEvent(new CustomEvent(`moo-cmd:${cmd}`))
}

export function onGuideCommand(cmd: GuideCommand, fn: () => void) {
  window.addEventListener(`moo-cmd:${cmd}`, fn)
  return () => window.removeEventListener(`moo-cmd:${cmd}`, fn)
}
