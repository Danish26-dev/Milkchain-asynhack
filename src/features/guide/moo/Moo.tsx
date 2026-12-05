import { Component, Suspense, lazy, useState, type ReactNode } from 'react'
import { hasWebGL } from '../../../lib/webgl'
import type { MooMood } from '../tour'
import { MooFallback } from './MooFallback'
import './moo.css'

// Three.js scene is its own chunk; loaded only once the guide is opened.
const MooScene = lazy(() => import('./MooScene'))

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const LABEL: Record<MooMood, string> = {
  idle: 'Moo the Milk Chain guide, standing by',
  entering: 'Moo the Milk Chain guide, arriving',
  greeting: 'Moo waving hello',
  listening: 'Moo listening, head tilted',
  explaining: 'Moo explaining',
  thinking: 'Moo thinking, looking up',
  celebrating: 'Moo celebrating',
  concerned: 'Moo looking concerned, ears lowered',
  leaving: 'Moo leaving',
}

/** The 3D character, with an SVG fallback without WebGL (force with ?webgl=0). */
export function Moo({ mood }: { mood: MooMood }) {
  const [webgl] = useState(hasWebGL)
  const fallback = <MooFallback mood={mood} label={LABEL[mood]} />
  if (!webgl) return fallback
  return (
    <Boundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <MooScene mood={mood} label={LABEL[mood]} />
      </Suspense>
    </Boundary>
  )
}
