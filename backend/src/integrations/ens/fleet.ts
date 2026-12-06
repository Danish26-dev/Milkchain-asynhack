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

/** `fromBlock`: where to start scanning for registrations (the subname registry's deployment block). */
export function liveEnsReader(fromBlock: bigint): EnsReader {
  return {
    address: ensAddress,
    text: ensText,
    data: ensData,

    async subnames(parent: string) {
      const parentLabel = parent.replace(/\.eth$/, '')
      const sub = (await publicClient.readContract({ address: ENS.ethRegistry, abi: registryAbi, functionName: 'getSubregistry', args: [parentLabel] })) as Address
      if (/^0x0+$/.test(sub)) return []
      const logs = await publicClient.getLogs({ address: sub, event: labelRegistered, fromBlock, toBlock: 'latest' })
      const labels = [...new Set(logs.map((l) => l.args.label!).filter(Boolean))]
      // Keep only names that are still registered (2 = REGISTERED); a pruned agent disappears.
      const live = await Promise.all(labels.map(async (label) => ((await publicClient.readContract({ address: sub, abi: subStatusAbi, functionName: 'getStatus', args: [BigInt(keccak256(toHex(label)))] })) === 2 ? label : null)))
      return live.filter((l): l is string => !!l).map((l) => `${l}.${parent}`)
    },

    ownedAccounts(name: string): Promise<OwnedAccount[]> {
      return verifyOwnedAccounts({ name, recordsChainId: SEPOLIA, accountChainId: SEPOLIA, readData: (k) => ensData(name, k), client: publicClient })
    },

    async erc8004AgentId(owner: Address) {
      const logs = await publicClient.getLogs({ address: CONTRACTS.erc8004IdentityRegistry, event: erc8004Registered, args: { owner }, fromBlock, toBlock: 'latest' })
      return logs.length ? logs[logs.length - 1].args.agentId! : null
    },
  }
}
