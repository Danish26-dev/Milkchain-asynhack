import type { Address } from 'viem'
import { INVESTIGATOR_REGISTRATION_KEY, PARENT, type EnsReader } from '../src/api/agents.ts'
import { AGENT_ACCOUNTS } from '../src/integrations/agent-accounts.ts'
import { encodePaymentPreference, PAYMENT_KEY } from '../src/integrations/ens/agent-records.ts'

/**
 * Offline stand-in for Sepolia ENS. It answers what the live records hold (compare with
 * `npm run ens:fleet` and `npm run ens:check`), so tests never touch the network.
 * `unconsented` lists names whose address has NOT signed ENSIP-28 consent.
 */
export const USDC_SEPOLIA: Address = '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238'
const AGENTS = ['processor', 'distributor', 'retailer', 'investigator'].map((l) => `${l}.${PARENT}`)

export function ensStub(opts: { unconsented?: string[] } = {}): EnsReader {
  return {
    address: async (name) => (AGENT_ACCOUNTS[name] ?? null) as Address | null,
    text: async (name, key) => {
      if (key === 'agent-context' && AGENTS.includes(name)) {
        const role = name.split('.')[0]
        return `# ${name}\n\nSimulated Milk Chain ${role} agent.\n\n**Role:** ${role}\n**Capabilities:** scan_package`
      }
      if (key === INVESTIGATOR_REGISTRATION_KEY && name === `investigator.${PARENT}`) return '1'
      return null
    },
    data: async (name, key) => (key === PAYMENT_KEY && AGENTS.includes(name) ? encodePaymentPreference([{ chainId: 11155111, token: USDC_SEPOLIA }, { chainId: 11155111, token: null }]) : null),
    subnames: async (parent) => (parent === PARENT ? AGENTS : []),
    ownedAccounts: async (name) => {
      const account = AGENT_ACCOUNTS[name]
      if (!account) return []
      const ok = !opts.unconsented?.includes(name)
      return [{ account, verified: ok, expiresAt: ok ? 1_900_000_000 : null, method: ok ? ('ecrecover' as const) : null, reason: ok ? null : 'bad signature' }]
    },
    erc8004AgentId: async (owner) => (owner.toLowerCase() === AGENT_ACCOUNTS[`investigator.${PARENT}`].toLowerCase() ? 11836n : null),
  }
}
