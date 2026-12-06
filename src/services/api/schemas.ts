import { z } from 'zod'

/**
 * Frontend view of Milk Chain data. These schemas are the PROPOSED contract
 * with Omkar's backend (docs/FRONTEND_INTEGRATION.md) and validate every
 * response at the boundary, so a contract mismatch shows up as an explicit
 * error instead of a broken screen.
 */

const iso = z.string().min(1)
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'expected 32-byte hex')
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'expected address')

/** Where a record comes from. Only `onchain` may ever be presented as a blockchain transaction. */
export const Provenance = z.enum(['onchain', 'offchain', 'signed', 'demo'])

export const ChainRef = z.object({
  txHash: hex32,
  chainId: z.number().int(),
  blockNumber: z.number().int().optional(),
})

export const Role = z.enum(['farmer', 'collection_centre', 'processor', 'distributor', 'retailer', 'food_safety_officer', 'administrator'])

export const RiskLevel = z.enum(['high', 'medium', 'low', 'none'])

export const GeoPoint = z.object({ lat: z.number(), lng: z.number(), area: z.string() })

export const Participant = z.object({
  id: z.string(),
  role: Role,
  name: z.string(),
  ensName: z.string().nullable().optional(),
  walletAddress: address.nullable().optional(),
  location: GeoPoint,
  simulated: z.boolean(),
  risk: RiskLevel.default('none'),
  riskSignals: z.array(z.string()).default([]),
  inventory: z.object({ cartons: z.number(), packages: z.number() }).nullable().optional(),
  relatedBatchIds: z.array(z.string()).default([]),
})

export const TestParameter = z.object({
  name: z.string(),
  value: z.string(),
  limit: z.string().optional(),
  result: z.enum(['pass', 'fail', 'not_tested']),
})

export const QualityTest = z.object({
  id: z.string(),
  batchId: z.string(),
  lab: z.string(),
  testedAt: iso,
  parameters: z.array(TestParameter),
  evidenceUri: z.string().nullable().optional(),
  evidenceHash: z.string().nullable().optional(),
  provenance: Provenance,
})

export const JourneyStage = z.enum(['farm', 'collection_centre', 'quality_testing', 'processing', 'packaging', 'distributor', 'retailer', 'consumer'])

export const JourneyEvent = z.object({
  stage: JourneyStage,
  participant: z.object({ id: z.string(), name: z.string(), role: Role.or(z.literal('consumer')), ensName: z.string().nullable().optional() }),
  location: z.string(),
  timestamp: iso,
  agent: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  evidence: z.array(z.object({ label: z.string(), value: z.string(), uri: z.string().nullable().optional() })).default([]),
  provenance: Provenance,
  chainRef: ChainRef.nullable().optional(),
})

export const MerkleProof = z.object({
  scheme: z.string(),
  leaf: hex32,
  proof: z.array(hex32),
  root: hex32,
})

export const VerificationStatus = z.enum(['verified', 'suspicious', 'invalid', 'revoked', 'unknown'])

export const Verification = z.object({
  packageId: z.string(),
  status: VerificationStatus,
  statusReasons: z.array(z.string()).default([]),
  product: z
    .object({
      name: z.string(),
      brand: z.string(),
      processorId: z.string(),
      processorName: z.string(),
      sizeMl: z.number(),
      manufacturedAt: iso,
      expiresAt: iso,
    })
    .nullable(),
  lotId: z.string().nullable(),
  cartonId: z.string().nullable().optional(),
  retailer: z.object({ id: z.string(), name: z.string(), area: z.string() }).nullable().optional(),
  journey: z.array(JourneyEvent).default([]),
  tests: z.array(QualityTest).default([]),
  proof: MerkleProof.nullable().optional(),
  batchCommitment: z.object({ root: hex32, chainRef: ChainRef }).nullable().optional(),
  duplicateAssessment: z
    .object({
      scanCount: z.number(),
      distinctLocations: z.number(),
      assessment: z.enum(['normal', 'watch', 'suspicious']),
      explanation: z.string(),
    })
    .nullable()
    .optional(),
  provenance: Provenance,
})

export const ComplaintCategory = z.enum(['suspicious_identity', 'duplicate_qr', 'packaging_tampering', 'suspicious_quality', 'product_mismatch', 'other'])

export const ComplaintStatus = z.enum(['received', 'under_review', 'linked_to_investigation', 'resolved', 'closed'])

export const NewComplaint = z.object({
  packageId: z.string().min(1),
  batchId: z.string().nullable(),
  category: ComplaintCategory,
  retailerName: z.string().min(2).max(120),
  purchaseLocation: z.string().min(2).max(160),
  purchaseDate: z.string().min(1),
  description: z.string().min(20).max(2000),
  approximateLocation: z.object({ lat: z.number(), lng: z.number(), accuracyM: z.number() }).nullable(),
  clientDraftId: z.string(),
})

export const Complaint = z.object({
  id: z.string(),
  reference: z.string(),
  packageId: z.string(),
  batchId: z.string().nullable(),
  productName: z.string().nullable().optional(),
  category: ComplaintCategory,
  submittedAt: iso,
  status: ComplaintStatus,
  investigationStatus: z.enum(['none', 'queued', 'open', 'closed']),
  caseId: z.string().nullable().optional(),
  updates: z.array(z.object({ at: iso, message: z.string() })).default([]),
  provenance: Provenance,
})

export const MilkBatch = z.object({
  id: z.string(),
  farmerIds: z.array(z.string()),
  collectionCentreId: z.string(),
  volumeLitres: z.number(),
  collectedAt: iso,
  testIds: z.array(z.string()),
  status: z.enum(['collected', 'tested', 'transferred', 'accepted', 'rejected']),
  provenance: Provenance,
})

export const ProductionLot = z.object({
  id: z.string(),
  processorId: z.string(),
  inputBatchIds: z.array(z.string()),
  productName: z.string(),
  packageCount: z.number(),
  cartonCount: z.number(),
  producedAt: iso,
  merkleRoot: hex32.nullable(),
  commitment: ChainRef.nullable(),
  reconciliation: z.object({ expectedPackages: z.number(), identitiesIssued: z.number(), shipped: z.number() }),
  provenance: Provenance,
})

export const Shipment = z.object({
  id: z.string(),
  fromId: z.string(),
  toId: z.string(),
  cartonIds: z.array(z.string()),
  dispatchedAt: iso,
  receivedAt: iso.nullable(),
  status: z.enum(['in_transit', 'received', 'discrepancy']),
  provenance: Provenance,
})

export const ScanEvent = z.object({
  id: z.string(),
  packageId: z.string(),
  at: iso,
  location: GeoPoint,
  onRecordedRoute: z.boolean(),
})

export const Investigation = z.object({
  caseId: z.string(),
  risk: RiskLevel.exclude(['none']),
  status: z.enum(['open', 'under_review', 'resolved']),
  title: z.string(),
  region: z.string(),
  suspectedDistributorId: z.string().nullable(),
  batchIds: z.array(z.string()),
  duplicateEvents: z.number(),
  complaintCount: z.number(),
  affectedRetailerIds: z.array(z.string()),
  openedAt: iso,
  summary: z.string(),
  reasoning: z.array(z.string()),
  evidence: z.array(z.object({ id: z.string(), kind: z.string(), description: z.string(), provenance: Provenance, chainRef: ChainRef.nullable().optional() })),
  recommendations: z.array(z.object({ id: z.string(), action: z.string(), rationale: z.string(), requiresApproval: z.boolean(), proposalId: z.string().nullable().optional() })),
  humanReview: z.object({ status: z.enum(['awaiting_review', 'in_review', 'approved', 'rejected']), reviewer: z.string().nullable().optional(), decidedAt: iso.nullable().optional(), note: z.string().nullable().optional() }),
  scanEvents: z.array(ScanEvent),
  complaintIds: z.array(z.string()),
  movements: z.array(z.object({ shipmentId: z.string(), fromId: z.string(), toId: z.string(), at: iso, note: z.string().nullable().optional() })),
  /** The deterministic evidence engine's own text, kept alongside any AI narration. */
  analysis: z.object({ summary: z.string(), reasoning: z.array(z.string()), engine: z.string() }).optional(),
  /** Who wrote `summary` and `reasoning`: Gemini (only if it passed the citation guard) or the deterministic engine. */
  narrative: z
    .object({ source: z.enum(['gemini', 'deterministic']), model: z.string().nullable(), generatedAt: iso.nullable().optional(), rejectedReason: z.string().nullable().optional() })
    .nullable()
    .optional(),
  provenance: Provenance,
})

export const InvestigationSummary = Investigation.pick({
  caseId: true,
  risk: true,
  status: true,
  title: true,
  region: true,
  suspectedDistributorId: true,
  batchIds: true,
  duplicateEvents: true,
  complaintCount: true,
  affectedRetailerIds: true,
  openedAt: true,
  provenance: true,
})

export const Agent = z.object({
  id: z.string(),
  ensName: z.string(),
  role: z.string(),
  description: z.string(),
  capabilities: z.array(z.string()),
  mcpEndpoint: z.string().nullable(),
  account: address.nullable(),
  registryId: z.string().nullable(),
  chainId: z.number().int(),
  status: z.enum(['online', 'degraded', 'offline', 'unknown']),
  lastActiveAt: iso.nullable(),
  /** Whether the backend reports this name as registered. The frontend still resolves it independently. */
  registered: z.boolean(),
  provenance: Provenance,
})

export const GovernanceProposal = z.object({
  id: z.string(),
  onchainId: hex32.nullable(),
  caseId: z.string().nullable(),
  action: z.string(),
  riskExplanation: z.string(),
  evidenceRefs: z.array(z.string()),
  distributorId: z.string().nullable(),
  batchIds: z.array(z.string()),
  requiredApproval: z.string(),
  proposedBy: z.string(),
  proposedAt: iso,
  status: z.enum(['pending', 'approved', 'rejected', 'executed', 'failed']),
  chainRef: ChainRef.nullable(),
  provenance: Provenance,
})

export const GovernanceExecution = z.object({
  id: z.string(),
  operation: z.string(),
  actorRole: z.string(),
  actor: z.string(),
  outcome: z.enum(['executed', 'rejected_by_policy', 'reverted', 'pending']),
  /** True when the outcome was enforced and mined on-chain (so a refusal is an on-chain rejection, not an app-side check). */
  confirmedOnChain: z.boolean().optional(),
  reason: z.string().nullable(),
  at: iso,
  chainRef: ChainRef.nullable(),
  provenance: Provenance,
})

export const GovernanceState = z.object({
  governedAccount: address.nullable(),
  chainId: z.number().int(),
  roles: z.array(z.object({ role: z.string(), holders: z.array(z.string()) })),
  /** Where the role holders were read from, e.g. "chain" when read live from the governed account. */
  rolesSource: z.string().optional(),
  allowedOperations: z.array(z.object({ operation: z.string(), allowedRoles: z.array(z.string()) })),
  proposals: z.array(GovernanceProposal),
  executions: z.array(GovernanceExecution),
  provenance: Provenance,
})

export const ActivityEvent = z.object({
  id: z.string(),
  type: z.enum(['batch_commitment', 'production_event', 'merkle_root', 'supply_chain_event', 'investigation_proposal', 'human_approval', 'governance_execution']),
  title: z.string(),
  at: iso,
  actor: z.string(),
  ensName: z.string().nullable(),
  status: z.enum(['confirmed', 'pending', 'failed', 'recorded']),
  provenance: Provenance,
  chainRef: ChainRef.nullable(),
  details: z.record(z.string(), z.string()).default({}),
})

export const LotCarton = z.object({
  cartonId: z.string(),
  lotId: z.string(),
  packageIds: z.array(z.string()),
  shipmentId: z.string().nullable(),
  provenance: Provenance,
})

/** A consumer verification event submitted for duplicate-identity analysis. */
export const ScanInput = z.object({
  /** Pseudonymous per-device ID, so repeat visits from one phone are not counted as separate packages. */
  deviceId: z.string().min(1),
  location: GeoPoint,
  at: iso,
})

/**
 * Backend response to POST /scans (docs/API.md). A scan without the QR's token, or with a wrong
 * one, is recorded but `counted: false`, with the reason in plain language.
 */
export const ScanRecorded = z.object({
  scanId: z.string(),
  recordedAt: iso,
  counted: z.boolean(),
  notCountedReason: z.string().nullable().optional(),
  verification: Verification,
})

/** A consumer's physical verification of a package, sent from the verify page. */
export const ScanSubmission = z.object({
  /** Random per-browser value, reused across scans (src/lib/scanSession.ts). */
  sessionId: z.string().min(8).max(100),
  /** The QR's ?t= value, forwarded unchanged. Never derived by the frontend. */
  token: z.string().max(64).nullable(),
  location: z.object({ lat: z.number(), lng: z.number(), accuracyM: z.number().nullable().optional() }).nullable(),
})

export const ScanAssessment = z.object({
  packageId: z.string(),
  scanId: z.string(),
  kind: z.enum(['first_scan', 'repeat_visit', 'separate_package']),
  assessment: z.enum(['normal', 'watch', 'suspicious']),
  title: z.string(),
  explanation: z.string(),
  distinctDevices: z.number().int(),
  scans: z.array(ScanEvent.extend({ deviceId: z.string() })),
  comparison: z
    .object({ fromArea: z.string(), toArea: z.string(), distanceKm: z.number(), minutesApart: z.number(), impliedSpeedKmh: z.number() })
    .nullable(),
  provenance: Provenance,
})

export const Page = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), page: z.number().int(), pageSize: z.number().int(), total: z.number().int() })

export const Overview = z.object({
  metrics: z.object({
    verificationEvents: z.number(),
    registeredIdentities: z.number(),
    suspiciousDuplicates: z.number(),
    complaints: z.number(),
    openInvestigations: z.number(),
    highRiskClusters: z.number(),
  }),
  duplicateActivity: z.array(z.object({ date: z.string(), duplicates: z.number(), scans: z.number() })),
  complaintsByRegion: z.array(z.object({ region: z.string(), complaints: z.number() })),
  suspiciousDistribution: z.array(z.object({ date: z.string(), events: z.number() })),
  retailerClusters: z.array(z.object({ retailerId: z.string(), name: z.string(), area: z.string(), anomalies: z.number(), complaints: z.number() })),
  investigationStatus: z.array(z.object({ status: z.string(), count: z.number() })),
  relatedBatches: z.array(z.object({ batchId: z.string(), cases: z.number(), duplicates: z.number() })),
  provenance: Provenance,
})

export const Me = z.object({
  address: address,
  participantId: z.string().nullable(),
  roles: z.array(Role),
  displayName: z.string().nullable(),
})

export type Provenance = z.infer<typeof Provenance>
export type ChainRef = z.infer<typeof ChainRef>
export type Role = z.infer<typeof Role>
export type RiskLevel = z.infer<typeof RiskLevel>
export type Participant = z.infer<typeof Participant>
export type QualityTest = z.infer<typeof QualityTest>
export type JourneyStage = z.infer<typeof JourneyStage>
export type JourneyEvent = z.infer<typeof JourneyEvent>
export type MerkleProof = z.infer<typeof MerkleProof>
export type Verification = z.infer<typeof Verification>
export type VerificationStatus = z.infer<typeof VerificationStatus>
export type ComplaintCategory = z.infer<typeof ComplaintCategory>
export type NewComplaint = z.infer<typeof NewComplaint>
export type Complaint = z.infer<typeof Complaint>
export type MilkBatch = z.infer<typeof MilkBatch>
export type ProductionLot = z.infer<typeof ProductionLot>
export type Shipment = z.infer<typeof Shipment>
export type ScanEvent = z.infer<typeof ScanEvent>
export type Investigation = z.infer<typeof Investigation>
export type InvestigationSummary = z.infer<typeof InvestigationSummary>
export type Agent = z.infer<typeof Agent>
export type GovernanceProposal = z.infer<typeof GovernanceProposal>
export type GovernanceExecution = z.infer<typeof GovernanceExecution>
export type GovernanceState = z.infer<typeof GovernanceState>
export type ActivityEvent = z.infer<typeof ActivityEvent>
export type Overview = z.infer<typeof Overview>
export type Me = z.infer<typeof Me>
export type LotCarton = z.infer<typeof LotCarton>
export type ScanInput = z.infer<typeof ScanInput>
export type ScanAssessment = z.infer<typeof ScanAssessment>
export type ScanRecorded = z.infer<typeof ScanRecorded>
export type ScanSubmission = z.infer<typeof ScanSubmission>
export type PageOf<T> = { items: T[]; page: number; pageSize: number; total: number }
