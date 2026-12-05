/**
 * Agent registry served by GET /api/agents.
 *
 * HONESTY NOTE: ENS registration (milkchain.eth on Sepolia) is not done yet. Until it is,
 * every agent is reported `registered: false`, `status: 'unknown'`, no account, no registry id.
 * The frontend resolves names on-chain itself and will show "not resolved". Records here are
 * replaced by real on-chain data in the ENS milestone (docs/ENS_INTEGRATION.md).
 */
export const SEPOLIA_CHAIN_ID = 11155111

export const AGENT_DEFS = [
  { id: 'processor-agent', ensName: 'processor.milkchain.eth', role: 'processor', description: 'Registers authorised production lots and issues package identities.', capabilities: ['register_lot', 'issue_identities', 'accept_batch', 'reject_batch'] },
  { id: 'distributor-agent', ensName: 'distributor.milkchain.eth', role: 'distributor', description: 'Receives and transfers cartons. Cannot modify laboratory evidence.', capabilities: ['receive_shipment', 'dispatch_shipment', 'scan_package'] },
  { id: 'retailer-agent', ensName: 'retailer.milkchain.eth', role: 'retailer', description: 'Receives stock and verifies packages at the shelf.', capabilities: ['receive_shipment', 'scan_package'] },
  { id: 'investigator-agent', ensName: 'investigator.milkchain.eth', role: 'investigator', description: 'Master Investigation Agent. Correlates duplicate QR events, complaints and distribution records into evidence-backed leads. Proposes; never enforces.', capabilities: ['analyze_duplicates', 'correlate_complaints', 'generate_case_report', 'propose_investigation_action'] },
] as const

export const presentAgent = (a: (typeof AGENT_DEFS)[number]) => ({
  id: a.id,
  ensName: a.ensName,
  role: a.role,
  description: a.description,
  capabilities: [...a.capabilities],
  mcpEndpoint: null,
  account: null,
  registryId: null,
  chainId: SEPOLIA_CHAIN_ID,
  status: 'unknown' as const,
  lastActiveAt: null,
  registered: false,
  provenance: 'offchain' as const,
})
