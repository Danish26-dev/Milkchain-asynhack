import { keccak256, parseAbi, parseAbiItem, toHex, type Address } from 'viem'
import { publicClient } from '../common.ts'
import { CONTRACTS } from '../agent-accounts.ts'
import { ENS, registryAbi } from './contracts.ts'
import { ensAddress, ensData, ensText } from './resolve.ts'
import { verifyOwnedAccounts, type OwnedAccount } from './agent-records.ts'
import type { EnsReader } from '../../api/agents.ts'

/**
 * Live ENS reader for the API. Nothing about the agents is configured here: the fleet is the set of
 * names currently REGISTERED in milkchain.eth's subname registry (read from its LabelRegistered events),
 * and each agent's identity, records, owned accounts and registry entry are read from the chain.
 */
const labelRegistered = parseAbiItem('event LabelRegistered(uint256 indexed tokenId, bytes32 indexed labelHash, string label, address owner, uint64 expiry, address indexed sender)')
const erc8004Registered = parseAbiItem('event Registered(uint256 indexed agentId, string agentURI, address indexed owner)')
const subStatusAbi = parseAbi(['function getStatus(uint256 anyId) view returns (uint8)'])
const SEPOLIA = 11155111

const erc721Abi = parseAbi(['function ownerOf(uint256 tokenId) view returns (address)'])
const CHUNK = 10_000n
const HEAD_LAG = 3n

/**
 * Incremental log scan: remembers the last block read and fetches only new blocks, in bounded chunks
 * (public RPCs reject large ranges). Progress survives a failed chunk; one scan runs at a time.
 */
function scanner<T>(fetch: (from: bigint, to: bigint) => Promise<T[]>, fromBlock: bigint) {
  let next = fromBlock
  const found: T[] = []
  let running: Promise<T[]> | null = null
  return () =>
    (running ??= (async () => {
      // Stay a few blocks behind the head: the public RPC is load-balanced, and a node one block behind the
      // one that answered getBlockNumber rejects a range ending at that block ("Invalid parameters").
      const latest = (await publicClient.getBlockNumber()) - HEAD_LAG
      while (next <= latest) {
        const to = next + CHUNK - 1n < latest ? next + CHUNK - 1n : latest
        found.push(...(await fetch(next, to).catch(() => fetch(next, to))))
        next = to + 1n
      }
      return found
    })().finally(() => {
      running = null
    }))
}

/** `fromBlock`: where to start scanning for registrations (the subname registry's deployment block). */
export function liveEnsReader(fromBlock: bigint): EnsReader {
  let labels: { registry: Address; scan: () => Promise<string[]> } | null = null
  const agentIds = new Map<string, () => Promise<bigint[]>>()
  return {
    address: ensAddress,
    text: ensText,
    data: ensData,

    async subnames(parent: string) {
      const parentLabel = parent.replace(/\.eth$/, '')
      const sub = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getSubregistry', args: [parentLabel] })) as Address
      if (/^0x0+$/.test(sub)) return []
      if (labels?.registry !== sub)
        labels = { registry: sub, scan: scanner(async (from, to) => (await publicClient.getLogs({ address: sub, event: labelRegistered, fromBlock: from, toBlock: to })).map((l) => l.args.label!).filter(Boolean), fromBlock) }
      const labelsFound = [...new Set(await labels.scan())]
      // Keep only names that are still registered (2 = REGISTERED); a pruned agent disappears.
      const live = await Promise.all(labelsFound.map(async (label) => ((await publicClient.readContract({ address: sub, abi: subStatusAbi, functionName: 'getStatus', args: [BigInt(keccak256(toHex(label)))] })) === 2 ? label : null)))
      return live.filter((l): l is string => !!l).map((l) => `${l}.${parent}`)
    },

    ownedAccounts(name: string): Promise<OwnedAccount[]> {
      return verifyOwnedAccounts({ name, recordsChainId: SEPOLIA, accountChainId: SEPOLIA, readData: (k) => ensData(name, k), client: publicClient })
    },

    async erc8004AgentId(owner: Address) {
      const key = owner.toLowerCase()
      if (!agentIds.has(key))
        agentIds.set(key, scanner(async (from, to) => (await publicClient.getLogs({ address: CONTRACTS.erc8004IdentityRegistry, event: erc8004Registered, args: { owner }, fromBlock: from, toBlock: to })).map((l) => l.args.agentId!), fromBlock))
      // Newest first; an entry counts only while this address still owns it (ERC-8004 ids are ERC-721 tokens).
      for (const id of [...(await agentIds.get(key)!())].reverse()) {
        const current = (await publicClient.readContract({ address: CONTRACTS.erc8004IdentityRegistry, abi: erc721Abi, functionName: 'ownerOf', args: [id] })) as Address
        if (current.toLowerCase() === key) return id
      }
      return null
    },
  }
}
