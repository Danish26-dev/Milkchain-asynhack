import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router/dom'
import { Toaster } from 'sonner'
import { router } from './app/router'
import { queryClient } from './app/queryClient'
import { PwaUpdatePrompt } from './components/pwa/PwaUpdatePrompt'
import './lib/pwa'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* reducedMotion="user" makes every Framer Motion animation respect prefers-reduced-motion */}
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-body)' } }} />
        <PwaUpdatePrompt />
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
