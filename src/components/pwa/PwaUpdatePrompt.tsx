import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Registers the service worker and tells the user when a new version is ready. */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: (e) => console.warn('Service worker registration failed', e),
  })

  useEffect(() => {
    if (!offlineReady) return
    toast.success('Milk Chain is ready to work offline.', { id: 'pwa-offline' })
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of Milk Chain is available.', {
      id: 'pwa-update',
      duration: Infinity,
      action: { label: 'Update', onClick: () => updateServiceWorker(true) },
      cancel: { label: 'Later', onClick: () => setNeedRefresh(false) },
    })
  }, [needRefresh, setNeedRefresh, updateServiceWorker])

  return null
}
