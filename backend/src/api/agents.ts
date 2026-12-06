import { AGENT_ACCOUNTS, CONTRACTS, INVESTIGATOR_AGENT_ID, SEPOLIA } from '../integrations/agent-accounts.ts'
import { agentRegistrationKey } from '../integrations/ens/erc7930.ts'

/**
 * Agent directory backed by LIVE ENS resolution (ENSv2 Universal Resolver on Sepolia).
 * A name is reported `registered: true` only when the chain returns an `addr` equal to the agent's
 * known account AND an ENSIP-26 `agent-context` record. If the RPC is unreachable the agent is
 * reported `status: 'unknown'`, never guessed. The frontend resolves the same names independently.
 */
export const SEPOLIA_CHAIN_ID = SEPOLIA

export const AGENT_DEFS = [
  { id: 'processor-agent', ensName: 'processor.milkchain.eth', role: 'processor', description: 'Registers authorised production lots and issues package identities.', capabilities: ['register_lot', 'issue_identities', 'accept_batch', 'reject_batch'] },
  { id: 'distributor-agent', ensName: 'distributor.milkchain.eth', role: 'distributor', description: 'Receives and transfers cartons. Cannot modify laboratory evidence.', capabilities: ['receive_shipment', 'dispatch_shipment', 'scan_package'] },
  { id: 'retailer-agent', ensName: 'retailer.milkchain.eth', role: 'retailer', description: 'Receives stock and verifies packages at the shelf.', capabilities: ['receive_shipment', 'scan_package'] },
  { id: 'investigator-agent', ensName: 'investigator.milkchain.eth', role: 'investigator', description: 'Master Investigation Agent. Correlates duplicate QR events, complaints and distribution records into evidence-backed leads. Proposes; never enforces.', capabilities: ['analyze_duplicates', 'correlate_complaints', 'generate_case_report', 'propose_investigation_action'] },
] as const

export type AgentDef = (typeof AGENT_DEFS)[number]

/** ENSIP-25 key linking investigator.milkchain.eth to its ERC-8004 entry. */
export const INVESTIGATOR_REGISTRATION_KEY = agentRegistrationKey(SEPOLIA, CONTRACTS.erc8004IdentityRegistry, INVESTIGATOR_AGENT_ID)

/** Records read for every agent. ENSIP-26 keys plus the ENSIP-25 key for the investigator. */
export const RECORD_KEYS = ['agent-context', 'agent-endpoint[mcp]', 'agent-endpoint[web]'] as const

/** Minimal ENS read interface so tests can run without network access. */
export interface EnsReader {
  address(name: string): Promise<`0x${string}` | null>
  text(name: string, key: string): Promise<string | null>
}

export type Resolution = {
  name: string
  address: `0x${string}` | null
  records: Record<string, string | null>
  resolvedAt: string
  error: string | null
}

const ALLOWED = /^([a-z0-9-]+\.)?milkchain\.eth$/

export class AgentDirectory {
  private cache = new Map<string, { at: number; value: Resolution }>()
  constructor(private readonly ens: EnsReader, private readonly ttlMs = 60_000) {}

  /** Only names in our namespace: the API must not become an open ENS proxy. */
  static isOurs(name: string) {
    return ALLOWED.test(name)
  }

  async resolve(name: string): Promise<Resolution> {
    const hit = this.cache.get(name)
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.value
    const keys = name === 'investigator.milkchain.eth' ? [...RECORD_KEYS, INVESTIGATOR_REGISTRATION_KEY] : [...RECORD_KEYS]
    let value: Resolution
    try {
      const [address, ...texts] = await Promise.all([this.ens.address(name), ...keys.map((k) => this.ens.text(name, k).catch(() => null))])
      value = { name, address, records: Object.fromEntries(keys.map((k, i) => [k, texts[i] || null])), resolvedAt: new Date().toISOString(), error: null }
    } catch (e) {
      value = { name, address: null, records: {}, resolvedAt: new Date().toISOString(), error: (e as Error).message.split('\n')[0].slice(0, 160) }
    }
    // Errors are cached briefly too, so a dead RPC does not turn every request into a 15 s wait.
    this.cache.set(name, { at: value.error ? Date.now() - this.ttlMs + 10_000 : Date.now(), value })
    return value
  }

  async present(def: AgentDef) {
    const r = await this.resolve(def.ensName)
    const expected = AGENT_ACCOUNTS[def.ensName]
    const accountMatches = !!r.address && r.address.toLowerCase() === expected.toLowerCase()
    const registered = accountMatches && !!r.records['agent-context']
    const ensip25 = def.ensName === 'investigator.milkchain.eth' && !!r.records[INVESTIGATOR_REGISTRATION_KEY]
    return {
      id: def.id,
      ensName: def.ensName,
      role: def.role,
      description: def.description,
      capabilities: [...def.capabilities],
      mcpEndpoint: r.records['agent-endpoint[mcp]'] ?? null,
      account: r.address ?? null,
      registryId: ensip25 ? `eip155:${SEPOLIA}:${CONTRACTS.erc8004IdentityRegistry}#${INVESTIGATOR_AGENT_ID}` : null,
      chainId: SEPOLIA,
      status: r.error ? ('unknown' as const) : registered ? ('online' as const) : ('degraded' as const),
      lastActiveAt: r.error ? null : r.resolvedAt,
      registered,
      provenance: registered ? ('onchain' as const) : ('offchain' as const),
    }
  }
}
