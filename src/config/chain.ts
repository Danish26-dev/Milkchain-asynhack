import { createPublicClient, http, type Chain } from 'viem'
import { mainnet, sepolia } from 'viem/chains'
import { env } from './env'

const SUPPORTED: Record<number, Chain> = { [sepolia.id]: sepolia, [mainnet.id]: mainnet }

/** The single chain Milk Chain operates on. Ethereum Sepolia during development. */
export const appChain: Chain = SUPPORTED[env.chainId] ?? sepolia

/** Read-only client used without a wallet (consumer proof checks, ENS resolution). */
export const publicClient = createPublicClient({ chain: appChain, transport: http(env.rpcUrl) })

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
