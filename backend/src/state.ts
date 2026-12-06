import { pad, toHex } from 'viem'
import type { Config } from './config.ts'
import type { ActivityRecord, Provenance, ChainRef } from './domain/types.ts'
import { buildWorld, type GroundTruth } from './simulation/scenario.ts'
import { analyze, type InvestigationCase } from './investigation/analyzer.ts'
import type { World } from './store/world.ts'
import { ChainRecords, type LogEntry } from './integrations/chain-records.ts'
import { PRINCIPALS } from './integrations/agent-accounts.ts'
import { Narrator } from './investigation/narrator.ts'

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

/** Step labels written by src/integrations/bloxchain/demos.ts. */
export const STEPS = {
  registerLot: (lotId: string) => `ALLOWED: processor agent registers production lot ${lotId}`,
  labEvidence: (batchId: string) => `ALLOWED: processor agent commits verified lab evidence hash for ${batchId}`,
  rejected: 'REJECTED: distributor agent attempts to modify verified lab evidence',
  selfApproval: 'REJECTED: investigator agent tries to approve its own proposal',
  request: (caseId: string) => `HUMAN-AUTHORISED 1/3: investigator agent requests investigation action for ${caseId}`,
  execute: (caseId: string) => `HUMAN-AUTHORISED 3/3: officer approval executed by the broadcaster for ${caseId}`,
}

/** Everything that a simulation reset replaces. */
export class AppState {
  world!: World
  /** Planted scenario answer key. Read by tests only, never by the analyzer or any route. */
  truth!: GroundTruth
  cases = new Map<string, InvestigationCase>()
  proposals: Proposal[] = []
  seq = { proposal: 0 }

  constructor(
    readonly config: Config,
    readonly chain: ChainRecords = ChainRecords.load(),
    readonly narrator: Narrator = new Narrator(null, null),
  ) {
    this.reset()
  }

  reset() {
    const built = buildWorld(this.config)
    this.world = built.world
    this.truth = built.truth
    this.cases.clear()
    this.proposals = []
    this.seq.proposal = 0
    this.applyChainToWorld()
  }

  /** Attaches real Sepolia transaction references to the simulated records they committed. */
  private applyChainToWorld() {
    const ref = (e: LogEntry | null) => ChainRecords.ref(e)
    for (const lot of this.world.lots.values()) {
      const e = this.chain.tx(STEPS.registerLot(lot.id))
      if (e) {
        lot.commitment = ref(e)
        lot.provenance = 'onchain'
      }
    }
    const activity: [LogEntry | null, ActivityRecord['type'], string, string][] = []
    for (const lot of this.world.lots.values()) activity.push([this.chain.tx(STEPS.registerLot(lot.id)), 'batch_commitment', `Lot ${lot.id} Merkle root committed through the governed account`, 'processor.milkchain.eth'])
    for (const b of this.world.batches.values()) activity.push([this.chain.tx(STEPS.labEvidence(b.id)), 'production_event', `Lab evidence hash for ${b.id} committed (simulated laboratory)`, 'processor.milkchain.eth'])
    activity.push([this.chain.tx(STEPS.rejected, 'reverted'), 'governance_execution', 'Governed account refused a distributor attempt to modify lab evidence', 'distributor.milkchain.eth'])
    activity.push([this.chain.tx(STEPS.selfApproval, 'reverted'), 'governance_execution', 'Governed account refused the investigator approving its own proposal', 'investigator.milkchain.eth'])
    for (const [e, type, title, ens] of activity) {
      if (!e) continue
      this.world.activity.push({
        id: this.world.nextActivityId(),
        type,
        title,
        at: e.at,
        actor: ens.split('.')[0],
        ensName: ens,
        status: e.status === 'success' ? 'confirmed' : 'failed',
        provenance: 'onchain',
        chainRef: ref(e),
        details: Object.fromEntries(Object.entries(e.detail ?? {}).filter(([, v]) => typeof v === 'string')),
      })
    }
  }

  /** On-chain investigation proposal for a case, if the human-authorised flow ran. */
  private applyChainToCase(c: InvestigationCase) {
    const req = this.chain.tx(STEPS.request(c.caseId))
    const exec = this.chain.tx(STEPS.execute(c.caseId))
    if (!req) return
    const rec = c.recommendations.find((r) => r.requiresApproval)
    const recordId = Number(req.detail?.txId ?? NaN)
    const executed = !!exec && exec.detail?.innerOutcome?.includes('COMPLETED')
    const id = `PROP-ONCHAIN-${recordId}`
    if (rec) rec.proposalId = id
    if (!this.proposals.some((p) => p.id === id)) {
      this.proposals.push({
        id,
        onchainId: Number.isFinite(recordId) ? pad(toHex(recordId), { size: 32 }) : null,
        caseId: c.caseId,
        action: rec?.action ?? 'Investigation action',
        riskExplanation: rec?.rationale ?? c.summary,
        evidenceRefs: c.evidence.filter((e) => e.kind === 'duplicate_scan' || e.kind === 'complaint').map((e) => e.id).slice(0, 20),
        distributorId: c.suspectedDistributorId,
        batchIds: c.batchIds,
        requiredApproval: 'Food-safety officer signature (Bloxchain Owner), executed by a separate broadcaster',
        proposedBy: 'investigator.milkchain.eth',
        proposedAt: req.at,
        status: executed ? 'executed' : 'pending',
        chainRef: ChainRecords.ref(executed ? exec : req),
        provenance: 'onchain',
      })
    }
    if (executed) {
      c.humanReview = { status: 'approved', reviewer: PRINCIPALS.officer, decidedAt: exec!.at, note: `Approved on-chain by the officer key (governed account record #${recordId}); executed by the broadcaster.` }
    }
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
      this.applyChainToCase(c)
      this.cases.set(c.caseId, c)
      for (const id of c.complaintIds) {
        const complaint = this.world.complaints.find((x) => x.id === id)
        if (complaint && complaint.caseId !== c.caseId) {
          complaint.caseId = c.caseId
          complaint.status = 'linked_to_investigation'
          complaint.updates.push({ at: c.openedAt, message: `Linked to investigation ${c.caseId}. A Milk Chain analyst will review it; no authority has been notified.` })
        }
      }
      // Narration runs in the background; the case is served deterministically until it is ready.
      if (this.narrator.enabled) void this.narrator.narrate(c, { background: true })
    }
    return fresh
  }
}
