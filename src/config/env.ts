import { isAddress, type Address } from 'viem'

export type AppMode = 'demo' | 'live'

const raw = import.meta.env

function readAddress(v: string | undefined): Address | null {
  if (!v) return null
  return isAddress(v) ? (v as Address) : null
}

/** The mode this build was made for (VITE_APP_MODE). */
export const buildMode: AppMode = raw.VITE_APP_MODE === 'live' ? 'live' : 'demo'

const DEMO_SESSION_KEY = 'mc-demo-session'

/**
 * The judge walkthrough (/demo/judge) is scripted on the labelled demo dataset. On a live build,
 * opening it switches THIS TAB into demo mode until "Leave demo" is pressed. The switch is explicit,
 * shown by the demo banner, and never happens on its own: a failing backend still shows an error.
 */
function demoSession(): boolean {
  if (buildMode !== 'live' || typeof window === 'undefined') return false
  const onDemoRoute = window.location.pathname.startsWith('/demo/')
  try {
    if (onDemoRoute) sessionStorage.setItem(DEMO_SESSION_KEY, '1')
    return onDemoRoute || sessionStorage.getItem(DEMO_SESSION_KEY) === '1'
  } catch {
    return onDemoRoute
  }
}

/** True when a live build is running the labelled judge demo in this tab. */
export const isDemoSession = demoSession()

/** Leaves the judge demo and reloads on live data. */
export function leaveDemoSession(to = '/') {
  try {
    sessionStorage.removeItem(DEMO_SESSION_KEY)
  } catch {
    /* storage blocked: the reload below still lands on a non-demo route */
  }
  window.location.assign(to)
}

export const env = {
  mode: (isDemoSession ? 'demo' : buildMode) as AppMode,
  apiBaseUrl: raw.VITE_API_BASE_URL?.replace(/\/+$/, '') || null,
  chainId: Number(raw.VITE_CHAIN_ID || 11155111),
  rpcUrl: raw.VITE_RPC_URL || undefined,
  walletConnectProjectId: raw.VITE_WALLETCONNECT_PROJECT_ID || null,
  ensParentName: raw.VITE_ENS_PARENT_NAME || 'milkchain.eth',
  batchRegistryAddress: readAddress(raw.VITE_BATCH_REGISTRY_ADDRESS),
  governedAccountAddress: readAddress(raw.VITE_GOVERNED_ACCOUNT_ADDRESS),
  mapTileUrl: raw.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  publicAppUrl: raw.VITE_PUBLIC_APP_URL?.replace(/\/+$/, '') || null,
  /** ENSv2 Universal Resolver on Sepolia, the one the backend resolves agents with (docs/ENS_INTEGRATION.md). */
  ensUniversalResolver: readAddress(raw.VITE_ENS_UNIVERSAL_RESOLVER) ?? ('0x24e1d8e068620b647ca097f961a61055f4f42d72' as Address),
  mapTileAttribution: raw.VITE_MAP_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}

export const isDemo = env.mode === 'demo'

/** Configuration problems that block live mode. Shown instead of silently falling back to demo data. */
export function liveConfigProblems(): string[] {
  if (env.mode !== 'live') return []
  const p: string[] = []
  if (!env.apiBaseUrl) p.push('VITE_API_BASE_URL is not set, so the Milk Chain backend cannot be reached.')
  if (raw.VITE_BATCH_REGISTRY_ADDRESS && !env.batchRegistryAddress) p.push('VITE_BATCH_REGISTRY_ADDRESS is not a valid address.')
  if (raw.VITE_GOVERNED_ACCOUNT_ADDRESS && !env.governedAccountAddress) p.push('VITE_GOVERNED_ACCOUNT_ADDRESS is not a valid address.')
  return p
}
