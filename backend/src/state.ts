import type { Config } from './config.ts'
import type { Provenance, ChainRef } from './domain/types.ts'
import { buildWorld, type GroundTruth } from './simulation/scenario.ts'
import { analyze, type InvestigationCase } from './investigation/analyzer.ts'
import type { World } from './store/world.ts'

export type Proposal = {
  id: string
  onchainId: `0x${string}` | null
  caseId: string | null
  action: string
  riskExplanation: string
  evidenceRefs: string[]
  distributorId: string | null
  batchIds: string[]
  requiredApproval: string
  proposedBy: string
  proposedAt: string
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed'
  chainRef: ChainRef | null
  provenance: Provenance
}

/** Everything that a simulation reset replaces. */
export class AppState {
  world: World
  /** Planted scenario answer key. Read by tests only, never by the analyzer or any route. */
  truth: GroundTruth
  cases = new Map<string, InvestigationCase>()
  proposals: Proposal[] = []
  seq = { proposal: 0 }

  constructor(readonly config: Config) {
    const built = buildWorld(config)
    this.world = built.world
    this.truth = built.truth
  }

  reset() {
    const built = buildWorld(this.config)
    this.world = built.world
    this.truth = built.truth
    this.cases.clear()
    this.proposals = []
    this.seq.proposal = 0
  }

  /**
   * Re-runs the investigator over current records. Case content is replaced, but the human
   * review state and complaint links of an existing case are preserved.
   */
  runAnalysis(): InvestigationCase[] {
    const fresh = analyze(this.world)
    for (const c of fresh) {
      const prev = this.cases.get(c.caseId)
      if (prev) {
        c.humanReview = prev.humanReview
        c.status = prev.status
        c.recommendations.forEach((r) => {
          r.proposalId = prev.recommendations.find((p) => p.id === r.id)?.proposalId ?? r.proposalId ?? null
        })
      }
      this.cases.set(c.caseId, c)
      for (const id of c.complaintIds) {
        const complaint = this.world.complaints.find((x) => x.id === id)
        if (complaint && complaint.caseId !== c.caseId) {
          complaint.caseId = c.caseId
          complaint.status = 'linked_to_investigation'
          complaint.updates.push({ at: c.openedAt, message: `Linked to investigation ${c.caseId}. A Milk Chain analyst will review it; no authority has been notified.` })
        }
      }
    }
    return fresh
  }
}
