import { isAddress, type Address } from 'viem'

export type AppMode = 'demo' | 'live'

const raw = import.meta.env

function readAddress(v: string | undefined): Address | null {
  if (!v) return null
  return isAddress(v) ? (v as Address) : null
}

export const env = {
  mode: (raw.VITE_APP_MODE === 'live' ? 'live' : 'demo') as AppMode,
  apiBaseUrl: raw.VITE_API_BASE_URL?.replace(/\/+$/, '') || null,
  chainId: Number(raw.VITE_CHAIN_ID || 11155111),
  rpcUrl: raw.VITE_RPC_URL || undefined,
  walletConnectProjectId: raw.VITE_WALLETCONNECT_PROJECT_ID || null,
  ensParentName: raw.VITE_ENS_PARENT_NAME || 'milkchain.eth',
  batchRegistryAddress: readAddress(raw.VITE_BATCH_REGISTRY_ADDRESS),
  governedAccountAddress: readAddress(raw.VITE_GOVERNED_ACCOUNT_ADDRESS),
  mapTileUrl: raw.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  publicAppUrl: raw.VITE_PUBLIC_APP_URL?.replace(/\/+$/, '') || null,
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
