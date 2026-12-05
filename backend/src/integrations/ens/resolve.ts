import { normalize } from 'viem/ens'
import type { Address } from 'viem'
import { publicClient } from '../common.ts'
import { ENS } from './contracts.ts'

/**
 * Real on-chain ENS reads through the ENSv2 Universal Resolver on Sepolia. Nothing here is cached
 * or hardcoded: every call is an `eth_call` against the chain. The backend API and the verification
 * scripts both use these functions.
 */
const universalResolverAddress = ENS.universalResolverV2 as Address

export async function ensAddress(name: string): Promise<Address | null> {
  return publicClient.getEnsAddress({ name: normalize(name), universalResolverAddress })
}

export async function ensText(name: string, key: string): Promise<string | null> {
  return publicClient.getEnsText({ name: normalize(name), key, universalResolverAddress })
}

export async function ensTexts(name: string, keys: readonly string[]): Promise<Record<string, string | null>> {
  const values = await Promise.all(keys.map((k) => ensText(name, k).catch(() => null)))
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]))
}
