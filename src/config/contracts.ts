import { parseAbi } from 'viem'
import { env } from './env'

/**
 * PROPOSED contract interfaces. Omkar owns the real contracts and ABIs.
 * These minimal fragments describe only what the frontend reads or calls,
 * and must be replaced with the deployed ABIs (see docs/FRONTEND_INTEGRATION.md).
 * Nothing here is called unless a contract address is configured.
 */
export const batchRegistryAbi = parseAbi(['function batchRoot(string lotId) view returns (bytes32)'])

export const governedAccountAbi = parseAbi([
  'function approveProposal(bytes32 proposalId)',
  'function rejectProposal(bytes32 proposalId)',
])

export const contracts = {
  batchRegistry: env.batchRegistryAddress ? { address: env.batchRegistryAddress, abi: batchRegistryAbi } : null,
  governedAccount: env.governedAccountAddress ? { address: env.governedAccountAddress, abi: governedAccountAbi } : null,
}
