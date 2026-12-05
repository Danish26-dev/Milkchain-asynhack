import { env } from '../../config/env'
import { httpApi } from './http'
import type { MilkChainApi } from './types'

/**
 * The one API instance the app uses. Chosen at build time by VITE_APP_MODE.
 * Live mode never falls back to demo data: a failing backend shows an error.
 * The demo adapter is code-split so it is not shipped in live builds' main path.
 */
let demo: Promise<MilkChainApi> | null = null
const loadDemo = () => (demo ??= import('./demo/demoApi').then((m) => m.demoApi))

export const api: MilkChainApi = new Proxy({} as MilkChainApi, {
  get(_t, prop: keyof MilkChainApi) {
    if (prop === 'kind') return env.mode
    if (env.mode === 'live') return httpApi[prop]
    return async (...args: unknown[]) => {
      const impl = await loadDemo()
      return (impl[prop] as (...a: unknown[]) => unknown)(...args)
    }
  },
})

export { ApiError } from './types'
export type * from './schemas'
