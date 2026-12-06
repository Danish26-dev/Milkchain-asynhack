import { useQuery } from '@tanstack/react-query'
import { normalize } from 'viem/ens'
import { Badge } from '../../components/ui'
import { appChain, publicClient } from '../../config/chain'
import { env } from '../../config/env'
import { AGENT_CONTEXT_KEY, AGENT_MCP_KEY, AGENT_WEB_KEY } from '../../lib/ensAgent'
import { shortHex } from '../../lib/format'

/**
 * Text records read for every agent name. These are the standard keys Omkar published on Sepolia
 * (ENSIP-26 agent-context / agent-endpoint[...]); there are no com.milkchain.* records.
 */
export const ENS_TEXT_KEYS = ['description', 'url', AGENT_CONTEXT_KEY, AGENT_MCP_KEY, AGENT_WEB_KEY] as const

export type EnsRecords = {
  name: string
  address: `0x${string}` | null
  resolver: `0x${string}` | null
  /** Text records that exist, keyed by record key. Missing records are absent, never empty strings. */
  texts: Record<string, string>
}

// Resolve through the same ENSv2 Universal Resolver the backend uses, not viem's built-in default.
const ur = appChain.id === 11155111 ? { universalResolverAddress: env.ensUniversalResolver } : {}

/**
 * Resolves a name directly on-chain via the ENS Universal Resolver. Never trusts a backend
 * "registered" flag. `extraKeys` adds per-name keys, such as the ENSIP-25 registration record.
 */
export function useEnsRecords(name: string | null | undefined, extraKeys: readonly string[] = []) {
  const keys = [...ENS_TEXT_KEYS, ...extraKeys]
  return useQuery({
    queryKey: ['ens', appChain.id, name, keys.join('|')],
    enabled: !!name,
    staleTime: 10 * 60_000,
    retry: 2,
    // Missing names and records come back as null; only RPC or transport failures throw. Letting
    // them throw keeps an outage from ever being shown as "not found".
    queryFn: async (): Promise<EnsRecords> => {
      const n = normalize(name!)
      const resolver = await publicClient.getEnsResolver({ name: n, ...ur })
      if (!resolver || /^0x0{40}$/i.test(resolver)) return { name: n, address: null, resolver: null, texts: {} }
      const [address, ...texts] = await Promise.all([publicClient.getEnsAddress({ name: n, ...ur }), ...keys.map((key) => publicClient.getEnsText({ name: n, key, ...ur }))])
      return {
        name: n,
        address: address ?? null,
        resolver,
        texts: Object.fromEntries(keys.map((k, i) => [k, texts[i]] as const).filter((e): e is readonly [string, string] => !!e[1])),
      }
    },
  })
}

export type EnsState = 'resolving' | 'resolved' | 'no_address' | 'not_registered' | 'error' | 'mismatch'

export function ensState(q: ReturnType<typeof useEnsRecords>, expected?: string | null): EnsState {
  if (q.isPending) return 'resolving'
  if (q.isError) return 'error'
  if (!q.data.resolver) return 'not_registered'
  if (!q.data.address) return 'no_address'
  if (expected && q.data.address.toLowerCase() !== expected.toLowerCase()) return 'mismatch'
  return 'resolved'
}

const LABEL: Record<EnsState, { tone: 'green' | 'neutral' | 'yellow' | 'red' | 'blue'; text: string }> = {
  resolving: { tone: 'blue', text: 'Resolving…' },
  resolved: { tone: 'green', text: `Resolved on ${appChain.name}` },
  // a wildcard resolver answers for unregistered subnames too, so a missing address is not "registered"
  no_address: { tone: 'yellow', text: 'No address record' },
  not_registered: { tone: 'neutral', text: `Not found on ${appChain.name}` },
  error: { tone: 'red', text: 'Resolution failed' },
  mismatch: { tone: 'red', text: 'Address differs from backend' },
}

export function EnsResolution({ name, expected }: { name: string; expected?: string | null }) {
  const q = useEnsRecords(name)
  const s = ensState(q, expected)
  return (
    <span className="row" style={{ gap: 6 }}>
      <Badge tone={LABEL[s].tone} dot>
        {LABEL[s].text}
      </Badge>
      {q.data?.address && <span className="hash">{shortHex(q.data.address, 4)}</span>}
    </span>
  )
}
