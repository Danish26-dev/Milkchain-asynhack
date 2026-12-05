import { Component, Suspense, lazy, useState, type ReactNode } from 'react'
import { hasWebGL } from '../../lib/webgl'
import { HeroFallback } from './HeroFallback'

// The 3D scene (Three.js + R3F) is split into its own chunk and only fetched when WebGL is available.
const HeroScene = lazy(() => import('./HeroScene'))

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <HeroFallback note="3D preview unavailable" /> : this.props.children
  }
}

export function HeroVisual() {
  const [webgl] = useState(hasWebGL)

  if (!webgl) return <HeroFallback note="Static preview · WebGL unavailable" />

  return (
    <SceneBoundary>
      <Suspense fallback={<HeroFallback />}>
        <HeroScene />
      </Suspense>
    </SceneBoundary>
  )
}
