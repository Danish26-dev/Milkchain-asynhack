import { parseAbi } from 'viem'
import { env } from './env'

/**
 * Contract interfaces the frontend reads. Omkar owns the contracts (contracts/MilkChainRegistry.sol,
 * ABI in contracts/build/MilkChainRegistry.json). The frontend only reads; it never writes.
 *
 * The governed account is a Bloxchain BasicAccount. Its approvals are meta-transactions signed by
 * the officer's wallet and submitted by the broadcaster, so the frontend calls none of its functions
 * and only links to it. (There is no approveProposal(bytes32) on it.)
 */
export const batchRegistryAbi = parseAbi(['function batchRoot(string lotId) view returns (bytes32)'])

export const contracts = {
  batchRegistry: env.batchRegistryAddress ? { address: env.batchRegistryAddress, abi: batchRegistryAbi } : null,
  governedAccount: env.governedAccountAddress ? { address: env.governedAccountAddress } : null,
}
