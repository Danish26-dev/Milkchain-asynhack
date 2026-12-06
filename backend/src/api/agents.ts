import type { Address, Hex } from 'viem'
import { CONTRACTS, SEPOLIA } from '../integrations/agent-accounts.ts'
import { agentRegistrationKey } from '../integrations/ens/erc7930.ts'
import { PAYMENT_KEY, parsePaymentPreference, type OwnedAccount } from '../integrations/ens/agent-records.ts'

/**
 * Agent directory backed entirely by ENS on Sepolia. Nothing about an agent is configured in code:
 *   - the fleet = names currently registered under milkchain.eth (its subname registry)
 *   - role, description, capabilities = parsed from the agent's ENSIP-26 `agent-context`
 *   - endpoint = `agent-endpoint[mcp]`
 *   - account trust = ENSIP-28: the name's `addr` must have signed consent on-chain
 *   - registry identity = the ERC-8004 entry owned by that account, confirmed by the ENSIP-25 record
 * If Sepolia is unreachable an agent is reported `status: "unknown"`, never guessed.
 */
export const SEPOLIA_CHAIN_ID = SEPOLIA
export const PARENT = 'milkchain.eth'

/**
 * Definitions used ONLY by the scripts that create the agents on-chain (src/integrations/ens/setup-agents.ts).
 * The API does not read this list; it discovers agents from ENS.
 */
export const AGENT_DEFS = [
  { id: 'processor-agent', ensName: 'processor.milkchain.eth', role: 'processor', description: 'Registers authorised production lots and issues package identities.', capabilities: ['register_lot', 'issue_identities', 'accept_batch', 'reject_batch'] },
  { id: 'distributor-agent', ensName: 'distributor.milkchain.eth', role: 'distributor', description: 'Receives and transfers cartons. Cannot modify laboratory evidence.', capabilities: ['receive_shipment', 'dispatch_shipment', 'scan_package'] },
  { id: 'retailer-agent', ensName: 'retailer.milkchain.eth', role: 'retailer', description: 'Receives stock and verifies packages at the shelf.', capabilities: ['receive_shipment', 'scan_package'] },
  { id: 'investigator-agent', ensName: 'investigator.milkchain.eth', role: 'investigator', description: 'Master Investigation Agent. Correlates duplicate QR events, complaints and distribution records into evidence-backed leads. Proposes; never enforces.', capabilities: ['analyze_duplicates', 'correlate_complaints', 'generate_case_report', 'propose_investigation_action'] },
] as const

export type AgentDef = (typeof AGENT_DEFS)[number]

/** ENSIP-25 key for an ERC-8004 entry on the official Sepolia Identity Registry. */
export const registrationKey = (agentId: bigint | number) => agentRegistrationKey(SEPOLIA, CONTRACTS.erc8004IdentityRegistry, agentId)
/** The investigator's key, kept for scripts and tests. */
export const INVESTIGATOR_REGISTRATION_KEY = registrationKey(11836)

export const RECORD_KEYS = ['agent-context', 'agent-endpoint[mcp]', 'agent-endpoint[web]'] as const

/** Everything the directory reads from the chain; tests provide an offline implementation. */
export interface EnsReader {
  address(name: string): Promise<Address | null>
  text(name: string, key: string): Promise<string | null>
  data?(name: string, key: string): Promise<Hex | null>
  subnames?(parent: string): Promise<string[]>
  ownedAccounts?(name: string): Promise<OwnedAccount[]>
  erc8004AgentId?(owner: Address): Promise<bigint | null>
}

export type Resolution = {
  name: string
  address: Address | null
  records: Record<string, string | null>
  ownedAccounts: OwnedAccount[]
  paymentPreferences: { chainId: number; token: Address | null; asset: string }[] | null
  erc8004: { agentId: string; registry: Address; ensip25Key: string; verified: boolean } | null
  resolvedAt: string
  error: string | null
}

const ALLOWED = /^([a-z0-9-]+\.)?milkchain\.eth$/

/** Parses role, description and capabilities out of an ENSIP-26 agent-context written by setup-agents.ts. */
export function parseContext(ctx: string | null) {
  if (!ctx) return { role: null, description: null, capabilities: [] as string[] }
  const role = ctx.match(/\*\*Role:\*\*\s*([a-z_]+)/i)?.[1]?.toLowerCase() ?? null
  const capabilities = (ctx.match(/\*\*Capabilities:\*\*\s*([^\n]+)/i)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const paragraphs = ctx.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !p.startsWith('#') && !p.startsWith('**'))
  return { role, description: paragraphs[0] ?? null, capabilities }
}

const assetName = (e: { chainId: number; token: Address | null }) =>
  e.token === null ? (e.chainId === SEPOLIA ? 'ETH (Sepolia)' : `native (chain ${e.chainId})`) : e.token.toLowerCase() === '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238' && e.chainId === SEPOLIA ? 'USDC (Sepolia)' : `token ${e.token} (chain ${e.chainId})`

export class AgentDirectory {
  private cache = new Map<string, { at: number; value: Resolution }>()
  private fleet: { at: number; names: string[] } | null = null
  private fleetInFlight: Promise<string[]> | null = null
  private inFlight = new Map<string, Promise<Resolution>>()
  constructor(private readonly ens: EnsReader, private readonly ttlMs = 60_000) {}

  /** Only names in our namespace: the API must not become an open ENS proxy. */
  static isOurs(name: string) {
    return ALLOWED.test(name)
  }

  /** The agent fleet: names currently registered under milkchain.eth, read from the chain. */
  /**
   * Throws if the fleet has never been read and the chain is unreachable: an empty list would be a false
   * "no agents". After one good read, a failure serves the last known fleet.
   */
  async names(): Promise<string[]> {
    if (this.fleet && Date.now() - this.fleet.at < this.ttlMs) return this.fleet.names
    if (!this.ens.subnames) return []
    this.fleetInFlight ??= this.ens
      .subnames(PARENT)
      .then((n) => {
        const names = [...n].sort()
        this.fleet = { at: Date.now(), names }
        return names
      })
      .catch((e) => {
        if (this.fleet) return this.fleet.names
        throw e
      })
      .finally(() => {
        this.fleetInFlight = null
      })
    return this.fleetInFlight
  }

  async resolve(name: string): Promise<Resolution> {
    const hit = this.cache.get(name)
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.value
    // Concurrent callers share one chain read.
    const pending = this.inFlight.get(name)
    if (pending) return pending
    const p = this.read(name).finally(() => this.inFlight.delete(name))
    this.inFlight.set(name, p)
    return p
  }

  private async read(name: string): Promise<Resolution> {
    let value: Resolution
    try {
      // A missing record resolves to null; only a failed RPC call throws. Any throw makes the whole
      // resolution an error (status "unknown") rather than a degraded-looking partial result.
      const [address, ...texts] = await Promise.all([this.ens.address(name), ...RECORD_KEYS.map((k) => this.ens.text(name, k))])
      const records: Record<string, string | null> = Object.fromEntries(RECORD_KEYS.map((k, i) => [k, texts[i] || null]))
      const [owned, pay, agentId] = await Promise.all([
        this.ens.ownedAccounts ? this.ens.ownedAccounts(name) : Promise.resolve([]),
        this.ens.data ? this.ens.data(name, PAYMENT_KEY) : Promise.resolve(null),
        address && this.ens.erc8004AgentId ? this.ens.erc8004AgentId(address) : Promise.resolve(null),
      ])
      let erc8004: Resolution['erc8004'] = null
      if (agentId !== null && agentId !== undefined) {
        const key = registrationKey(agentId)
        const v = await this.ens.text(name, key)
        records[key] = v || null
        erc8004 = { agentId: agentId.toString(), registry: CONTRACTS.erc8004IdentityRegistry, ensip25Key: key, verified: !!v }
      }
      const prefs = parsePaymentPreference(pay)
      value = { name, address, records, ownedAccounts: owned, paymentPreferences: prefs ? prefs.map((p) => ({ ...p, asset: assetName(p) })) : null, erc8004, resolvedAt: new Date().toISOString(), error: null }
    } catch (e) {
      value = { name, address: null, records: {}, ownedAccounts: [], paymentPreferences: null, erc8004: null, resolvedAt: new Date().toISOString(), error: (e as Error).message.split('\n')[0].slice(0, 160) }
    }
    // Errors are cached briefly too, so a dead RPC does not turn every request into a long wait.
    this.cache.set(name, { at: value.error ? Date.now() - this.ttlMs + 10_000 : Date.now(), value })
    // Bounded: callers only resolve the parent and registered agents, but never let the map grow without limit.
    if (this.cache.size > 256) this.cache.delete(this.cache.keys().next().value!)
    return value
  }

  async present(name: string) {
    const r = await this.resolve(name)
    const ctx = parseContext(r.records['agent-context'] ?? null)
    const label = name.split('.')[0]
    // Trust comes from the chain: the name's own address must have signed ENSIP-28 consent.
    const accountConsented = !!r.address && r.ownedAccounts.some((o) => o.verified && o.account.toLowerCase() === r.address!.toLowerCase())
    const registered = !!r.address && !!r.records['agent-context'] && accountConsented
    return {
      id: `${label}-agent`,
      ensName: name,
      role: ctx.role ?? label,
      description: ctx.description ?? '',
      capabilities: ctx.capabilities,
      mcpEndpoint: r.records['agent-endpoint[mcp]'] ?? null,
      account: r.address ?? null,
      registryId: r.erc8004?.verified ? `eip155:${SEPOLIA}:${r.erc8004.registry}#${r.erc8004.agentId}` : null,
      chainId: SEPOLIA,
      status: r.error ? ('unknown' as const) : registered ? ('online' as const) : ('degraded' as const),
      lastActiveAt: r.error ? null : r.resolvedAt,
      registered,
      provenance: registered ? ('onchain' as const) : ('offchain' as const),
      // Extra fields (ignored by the frontend schema, useful to clients and judges):
      accountConsent: accountConsented ? 'ENSIP-28 signed consent verified' : 'no verified ENSIP-28 consent for this address',
      ownedAccounts: r.ownedAccounts.filter((o) => o.verified).map((o) => ({ account: o.account, consentExpires: o.expiresAt ? new Date(o.expiresAt * 1000).toISOString() : null })),
      paymentPreferences: r.paymentPreferences ?? [],
      discoveredFrom: `${PARENT} subname registry on Sepolia`,
    }
  }

  async list() {
    return Promise.all((await this.names()).map((n) => this.present(n)))
  }

  /** The parent name or a registered agent. Used to stop public callers resolving arbitrary names. */
  async isKnown(name: string) {
    return name === PARENT || (await this.names()).includes(name)
  }
}
