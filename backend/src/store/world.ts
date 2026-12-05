import type {
  ActivityRecord,
  Carton,
  ComplaintRecord,
  MilkBatch,
  PackageIdentity,
  Participant,
  ProductionLot,
  QualityTest,
  ScanRecord,
  Shipment,
} from '../domain/types.ts'
import { PolicyError, can, type Action } from '../agents/roles.ts'
import type { Config } from '../config.ts'
import type { LotTree } from '../package-identity/merkle.ts'

/**
 * In-memory system of record. Seeded deterministically by simulation/scenario.ts and
 * rebuilt wholesale by POST /api/simulation/reset. Access goes through this class only,
 * so a MongoDB-backed implementation can replace it without touching routes (docs/ARCHITECTURE.md).
 */
export class World {
  readonly participants = new Map<string, Participant>()
  readonly batches = new Map<string, MilkBatch>()
  readonly tests = new Map<string, QualityTest>()
  readonly lots = new Map<string, ProductionLot>()
  readonly packages = new Map<string, PackageIdentity>()
  readonly cartons = new Map<string, Carton>()
  readonly shipments = new Map<string, Shipment>()
  readonly trees = new Map<string, LotTree>()
  readonly scans: ScanRecord[] = []
  readonly complaints: ComplaintRecord[] = []
  readonly activity: ActivityRecord[] = []
  /** Idempotency map: clientDraftId -> complaint id. */
  readonly draftIndex = new Map<string, string>()

  private seq = { scan: 0, complaint: 0, activity: 0 }

  constructor(readonly config: Config) {}

  nextScanId() {
    return `SCAN-${String(++this.seq.scan).padStart(6, '0')}`
  }
  nextComplaintNumber() {
    return ++this.seq.complaint
  }
  nextActivityId() {
    return `ACT-${String(++this.seq.activity).padStart(6, '0')}`
  }

  participant(id: string): Participant {
    const p = this.participants.get(id)
    if (!p) throw new Error(`Unknown participant ${id}`)
    return p
  }

  retailers() {
    return [...this.participants.values()].filter((p) => p.role === 'retailer')
  }
  distributors() {
    return [...this.participants.values()].filter((p) => p.role === 'distributor')
  }

  /** Runs `fn` only if the participant's role allows `action`; otherwise throws PolicyError. */
  act<T>(actorId: string, action: Action, fn: () => T): T {
    const actor = this.participant(actorId)
    if (!can(actor.role, action)) throw new PolicyError(actorId, action)
    return fn()
  }

  log(rec: Omit<ActivityRecord, 'id' | 'status' | 'provenance' | 'chainRef'> & Partial<Pick<ActivityRecord, 'status' | 'provenance' | 'chainRef'>>) {
    this.activity.push({ id: this.nextActivityId(), status: 'recorded', provenance: 'offchain', chainRef: null, ...rec })
  }

  packagesInCarton(cartonId: string) {
    return this.cartons.get(cartonId)?.packageIds ?? []
  }

  /** Shipments carrying a carton, oldest first. */
  shipmentsForCarton(cartonId: string) {
    return [...this.shipments.values()].filter((s) => s.cartonIds.includes(cartonId)).sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt))
  }
}
