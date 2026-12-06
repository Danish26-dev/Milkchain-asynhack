import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { Hex } from 'viem'
import { publicClient } from '../config/chain'
import { contracts } from '../config/contracts'
import { verifyPackageProof, type ProofCheck } from '../lib/merkle'
import type { Verification } from '../services/api/schemas'

export type OnchainRootState =
  | { state: 'not_configured' }
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'not_committed' }
  | { state: 'match'; root: Hex }
  | { state: 'mismatch'; root: Hex }

export type ProofResult = {
  /** Device-side Merkle check of the proof returned by the API. */
  proof: ProofCheck | { ok: false; reason: 'no_proof' }
  /** Root read directly from the batch registry contract, if one is configured. */
  onchain: OnchainRootState
  /** True only when the proof verifies AND its root equals the on-chain commitment. */
  onchainVerified: boolean
}

const ZERO = '0x0000000000000000000000000000000000000000000000000000000000000000'

export function useProofCheck(v: Verification | undefined): ProofResult {
  const proof = useMemo<ProofResult['proof']>(() => {
    if (!v?.proof || !v.lotId) return { ok: false, reason: 'no_proof' }
    return verifyPackageProof({ scheme: v.proof.scheme, packageId: v.packageId, lotId: v.lotId, leaf: v.proof.leaf as Hex, proof: v.proof.proof as Hex[], root: v.proof.root as Hex })
  }, [v])

  const registry = contracts.batchRegistry
  const q = useQuery({
    queryKey: ['batchRoot', registry?.address, v?.lotId],
    enabled: !!registry && !!v?.lotId,
    staleTime: 5 * 60_000,
    queryFn: async () => (await publicClient.readContract({ ...registry!, functionName: 'batchRoot', args: [v!.lotId!] })) as Hex,
  })

  let onchain: OnchainRootState
  if (!registry) onchain = { state: 'not_configured' }
  else if (q.isPending) onchain = { state: 'loading' }
  else if (q.isError) onchain = { state: 'error', message: (q.error as Error).message.split('\n')[0] }
  else if (!q.data || q.data === ZERO) onchain = { state: 'not_committed' }
  else onchain = v?.proof && q.data.toLowerCase() === v.proof.root.toLowerCase() ? { state: 'match', root: q.data } : { state: 'mismatch', root: q.data }

  // ON-CHAIN VERIFIED needs all three to agree: the device-checked Merkle proof, the root read from
  // the registry, and the backend's batchCommitment (docs/API.md). A missing commitment never passes.
  const commitmentMatches = onchain.state === 'match' && !!v?.batchCommitment && v.batchCommitment.root.toLowerCase() === onchain.root.toLowerCase()
  return { proof, onchain, onchainVerified: proof.ok && commitmentMatches }
}
