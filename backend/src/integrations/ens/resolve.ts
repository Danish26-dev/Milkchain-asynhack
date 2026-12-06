import { normalize, packetToBytes } from 'viem/ens'
import { decodeFunctionResult, encodeFunctionData, namehash, parseAbi, toHex, type Address, type Hex } from 'viem'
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

const urAbi = parseAbi(['function resolve(bytes name, bytes data) view returns (bytes, address)'])
const dataAbi = parseAbi(['function data(bytes32 node, string key) view returns (bytes)'])

/** ENSIP-24 data record, resolved through the ENSv2 Universal Resolver. Returns null when empty. */
export async function ensData(name: string, key: string): Promise<Hex | null> {
  const n = normalize(name)
  const call = encodeFunctionData({ abi: dataAbi, functionName: 'data', args: [namehash(n), key] })
  const [res] = await publicClient.readContract({ address: universalResolverAddress, abi: urAbi, functionName: 'resolve', args: [toHex(packetToBytes(n)), call] })
  const v = decodeFunctionResult({ abi: dataAbi, functionName: 'data', data: res }) as Hex
  return v && v !== '0x' ? v : null
}

export async function ensTexts(name: string, keys: readonly string[]): Promise<Record<string, string | null>> {
  const values = await Promise.all(keys.map((k) => ensText(name, k).catch(() => null)))
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]))
}
