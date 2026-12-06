import { useQuery } from '@tanstack/react-query'
import type { Hash } from 'viem'
import { appChain, publicClient } from '../../config/chain'
import type { ChainRef, GovernanceExecution } from '../../services/api/schemas'

/**
 * Shared by the Governance page and the landing page's trust section, so an outcome is classified
 * and re-checked the same way everywhere.
 */
export type ExecKind = 'executed_onchain' | 'executed_offchain' | 'refused_onchain' | 'refused_app' | 'reverted' | 'pending' | 'demo'

/** Keeps the four kinds of outcome apart, so an app-side refusal is never presented as an on-chain rejection. */
export function classify(e: GovernanceExecution): ExecKind {
  if (e.provenance === 'demo') return 'demo'
  if (e.outcome === 'pending') return 'pending'
  if (e.outcome === 'reverted') return 'reverted'
  const onchain = e.confirmedOnChain ?? (!!e.chainRef && e.provenance === 'onchain')
  if (e.outcome === 'rejected_by_policy') return onchain && e.chainRef ? 'refused_onchain' : 'refused_app'
  return onchain && e.chainRef ? 'executed_onchain' : 'executed_offchain'
}

/**
 * Reads a transaction receipt from the chain. getTransactionReceipt returns reverted receipts as-is;
 * wagmi's wait hook throws on them, which would hide exactly the refusals that must be proven.
 */
export function useReceipt(chainRef: ChainRef | null | undefined) {
  return useQuery({
    queryKey: ['txReceipt', chainRef?.chainId, chainRef?.txHash],
    enabled: !!chainRef && chainRef.chainId === appChain.id,
    staleTime: Infinity,
    retry: 2,
    queryFn: () => publicClient.getTransactionReceipt({ hash: chainRef!.txHash as Hash }),
  })
}

/** Confirms a contract exists at an address by reading its bytecode from the chain. */
export function useContractDeployed(address: string | null | undefined) {
  return useQuery({
    queryKey: ['bytecode', appChain.id, address],
    enabled: !!address,
    staleTime: 10 * 60_000,
    retry: 2,
    queryFn: async () => {
      const code = await publicClient.getCode({ address: address as `0x${string}` })
      return !!code && code !== '0x'
    },
  })
}
