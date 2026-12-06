import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_EVERY_MS = 30 * 60_000

/**
 * Registers the service worker. With registerType "autoUpdate" a new version installs, takes over
 * and reloads the page by itself. We also look for one whenever the app returns to the foreground
 * and every 30 minutes, so an installed PWA that stays open still picks up a deploy.
 */
export function PwaUpdatePrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) registration.update().catch(() => {})
      }
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', check)
    },
    onRegisterError: (e) => console.warn('Service worker registration failed', e),
  })

  useEffect(() => {
    if (!offlineReady) return
    toast.success('Milk Chain is ready to work offline.', { id: 'pwa-offline' })
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  return null
}
