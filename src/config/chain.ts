import { createPublicClient, fallback, http, type Chain, type Transport } from 'viem'
import { mainnet, sepolia } from 'viem/chains'
import { env } from './env'

const SUPPORTED: Record<number, Chain> = { [sepolia.id]: sepolia, [mainnet.id]: mainnet }

/** The single chain Milk Chain operates on. Ethereum Sepolia during development. */
export const appChain: Chain = SUPPORTED[env.chainId] ?? sepolia

/**
 * Public Sepolia endpoints tried in order after VITE_RPC_URL. Chosen by measurement: viem's
 * built-in default failed 2 of 10 rounds of the app's ENS, receipt and bytecode calls, publicnode
 * and Tenderly served 10 of 10. No keys: these are public endpoints.
 */
export const SEPOLIA_PUBLIC_RPCS = ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.gateway.tenderly.co'] as const

/** One transport for every chain read and the wallet config, falling back across endpoints. */
export function appTransport(): Transport {
  const urls = [...new Set([env.rpcUrl, ...(appChain.id === sepolia.id ? SEPOLIA_PUBLIC_RPCS : [])].filter((u): u is string => !!u))]
  const opts = { timeout: 10_000, retryCount: 1 }
  // the chain's built-in endpoint stays as the last resort
  return fallback([...urls.map((u) => http(u, opts)), http(undefined, opts)])
}

/** Read-only client used without a wallet (consumer proof checks, ENS resolution). */
export const publicClient = createPublicClient({ chain: appChain, transport: appTransport() })

export function explorerBase(chainId: number = appChain.id): string | null {
  return SUPPORTED[chainId]?.blockExplorers?.default.url ?? null
}

export function txUrl(hash: string, chainId?: number) {
  const base = explorerBase(chainId)
  return base ? `${base}/tx/${hash}` : null
}

export function addressUrl(address: string, chainId?: number) {
  const base = explorerBase(chainId)
  return base ? `${base}/address/${address}` : null
}

export function chainName(chainId: number) {
  return SUPPORTED[chainId]?.name ?? `Chain ${chainId}`
}
