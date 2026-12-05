import { lazy, Suspense } from 'react'
import { Outlet } from 'react-router'
import { useTour } from '../features/guide/store'

// The guide (overlay, Three.js scene, character) is fetched only on devices where the
// judge walkthrough was started from /demo/judge. Consumers never download it.
const GuideOverlay = lazy(() => import('../features/guide/GuideOverlay'))

export default function RootLayout() {
  const active = useTour((s) => s.active)
  return (
    <>
      <Outlet />
      {active && (
        <Suspense fallback={null}>
          <GuideOverlay />
        </Suspense>
      )}
    </>
  )
}
