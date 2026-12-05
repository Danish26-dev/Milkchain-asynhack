import { useQuery } from '@tanstack/react-query'
import { normalize } from 'viem/ens'
import { Badge } from '../../components/ui'
import { appChain, publicClient } from '../../config/chain'
import { shortHex } from '../../lib/format'

/**
 * Text-record keys the frontend reads for agent identities. PROPOSED, to be
 * confirmed with Omkar's ENS configuration (docs/FRONTEND_INTEGRATION.md).
 */
export const ENS_TEXT_KEYS = ['description', 'url', 'com.milkchain.role', 'com.milkchain.mcp', 'com.milkchain.context', 'com.milkchain.registry'] as const

export type EnsRecords = {
  name: string
  address: `0x${string}` | null
  resolver: `0x${string}` | null
  texts: Partial<Record<(typeof ENS_TEXT_KEYS)[number], string>>
}

/** Resolves a name directly on-chain via the ENS Universal Resolver. Never trusts a backend "registered" flag. */
export function useEnsRecords(name: string | null | undefined) {
  return useQuery({
    queryKey: ['ens', appChain.id, name],
    enabled: !!name,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<EnsRecords> => {
      const n = normalize(name!)
      const resolver = await publicClient.getEnsResolver({ name: n }).catch(() => null)
      if (!resolver || /^0x0{40}$/i.test(resolver)) return { name: n, address: null, resolver: null, texts: {} }
      const [address, ...texts] = await Promise.all([publicClient.getEnsAddress({ name: n }).catch(() => null), ...ENS_TEXT_KEYS.map((key) => publicClient.getEnsText({ name: n, key }).catch(() => null))])
      return {
        name: n,
        address: address ?? null,
        resolver,
        texts: Object.fromEntries(ENS_TEXT_KEYS.map((k, i) => [k, texts[i] ?? undefined]).filter(([, v]) => v)) as EnsRecords['texts'],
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
  no_address: { tone: 'yellow', text: 'Registered, no address set' },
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
