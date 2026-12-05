import type { Role } from '../domain/types.ts'

/**
 * Role-based action policy for the deterministic simulation agents.
 * Routine supply-chain roles are plain services, not LLMs. AI reasoning is reserved
 * for the Master Investigation Agent (src/investigation).
 *
 * This mirrors, off-chain, the permissions that Bloxchain will enforce on-chain
 * (docs/BLOXCHAIN_INTEGRATION.md): the same table seeds the on-chain role configuration.
 */
export type Action =
  | 'supply_milk'
  | 'aggregate_batch'
  | 'attach_test_evidence'
  | 'accept_batch'
  | 'reject_batch'
  | 'register_lot'
  | 'issue_identities'
  | 'dispatch_shipment'
  | 'receive_shipment'
  | 'scan_package'
  | 'modify_test_evidence'
  | 'propose_investigation_action'
  | 'approve_investigation_action'

export const ROLE_ACTIONS: Record<Role, readonly Action[]> = {
  farmer: ['supply_milk'],
  collection_centre: ['aggregate_batch', 'attach_test_evidence', 'dispatch_shipment'],
  processor: ['accept_batch', 'reject_batch', 'register_lot', 'issue_identities', 'dispatch_shipment'],
  distributor: ['receive_shipment', 'dispatch_shipment', 'scan_package'],
  retailer: ['receive_shipment', 'scan_package'],
  // Humans. The agent proposes; an officer approves; they are different principals.
  food_safety_officer: ['approve_investigation_action'],
  administrator: [],
}

/** Non-participant principals. */
export const INVESTIGATOR_ACTIONS: readonly Action[] = ['propose_investigation_action']

export class PolicyError extends Error {
  readonly code = 'policy_denied'
  constructor(readonly actorId: string, readonly action: Action) {
    super(`${actorId} is not permitted to perform "${action}"`)
    this.name = 'PolicyError'
  }
}

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action)
}
