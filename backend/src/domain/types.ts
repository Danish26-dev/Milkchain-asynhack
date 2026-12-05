/**
 * Milk Chain domain model (server side). Every record here is SYNTHETIC unless it
 * carries a real chainRef. See docs/DATA_MODEL.md.
 */

export type Role = 'farmer' | 'collection_centre' | 'processor' | 'distributor' | 'retailer' | 'food_safety_officer' | 'administrator'
export type RiskLevel = 'high' | 'medium' | 'low' | 'none'
export type Provenance = 'onchain' | 'offchain' | 'signed' | 'demo'

export type ChainRef = { txHash: `0x${string}`; chainId: number; blockNumber?: number }
export type GeoPoint = { lat: number; lng: number; area: string }

export type Participant = {
  id: string
  role: Role
  name: string
  location: GeoPoint
  ensName: string | null
  walletAddress: `0x${string}` | null
  simulated: true
  /** Distributor that serves this retailer, or null. Recorded network relationship. */
  distributorId: string | null
}

export type TestParameter = { name: string; value: string; limit?: string; result: 'pass' | 'fail' | 'not_tested' }

export type QualityTest = {
  id: string
  batchId: string
  lab: string
  testedAt: string
  parameters: TestParameter[]
  evidenceUri: string | null
  evidenceHash: string
  /** Always true in this project: no real laboratory is involved. */
  simulated: true
  provenance: Provenance
}

export type MilkBatchStatus = 'collected' | 'tested' | 'transferred' | 'accepted' | 'rejected'

export type MilkBatch = {
  id: string
  farmerIds: string[]
  collectionCentreId: string
  volumeLitres: number
  collectedAt: string
  testIds: string[]
  status: MilkBatchStatus
  /** Processor decision, with the reason recorded from test evidence. */
  decision: { by: string; at: string; reason: string } | null
  provenance: Provenance
}

export type ProductionLot = {
  id: string
  processorId: string
  inputBatchIds: string[]
  productName: string
  brand: string
  sizeMl: number
  packageCount: number
  cartonCount: number
  producedAt: string
  expiresAt: string
  /** Merkle root over package leaves. Null until built. */
  merkleRoot: `0x${string}` | null
  commitment: ChainRef | null
  provenance: Provenance
}

export type PackageStatus = 'issued' | 'active' | 'revoked'

export type PackageIdentity = {
  id: string
  lotId: string
  cartonId: string
  status: PackageStatus
  issuedAt: string
  revokedAt: string | null
  revokedReason: string | null
}

export type Carton = {
  id: string
  lotId: string
  packageIds: string[]
  /** Current custodian (participant id). */
  custodianId: string
}

export type ShipmentStatus = 'in_transit' | 'received' | 'discrepancy'

export type Shipment = {
  id: string
  fromId: string
  toId: string
  cartonIds: string[]
  dispatchedAt: string
  receivedAt: string | null
  status: ShipmentStatus
  provenance: Provenance
}

export type ScanSource = 'consumer' | 'retailer' | 'distributor'

export type ScanRecord = {
  id: string
  packageId: string
  at: string
  /** Opaque, anonymous per-device identifier supplied by the client. Stored hashed. */
  sessionHash: string
  location: GeoPoint | null
  accuracyM: number | null
  source: ScanSource
  /** Whether the supplied QR token matched. */
  tokenValid: boolean
}

export type ComplaintCategory = 'suspicious_identity' | 'duplicate_qr' | 'packaging_tampering' | 'suspicious_quality' | 'product_mismatch' | 'other'
export type ComplaintStatus = 'received' | 'under_review' | 'linked_to_investigation' | 'resolved' | 'closed'

export type ComplaintRecord = {
  id: string
  reference: string
  clientDraftId: string
  packageId: string
  batchId: string | null
  lotId: string | null
  category: ComplaintCategory
  retailerName: string
  /** Retailer resolved from the free-text name or the complaint location; null if no match. */
  matchedRetailerId: string | null
  purchaseLocation: string
  purchaseDate: string
  description: string
  approximateLocation: { lat: number; lng: number; accuracyM: number } | null
  attachments: { kind: 'photo' | 'invoice'; mime: string; bytes: number; sha256: string }[]
  submittedAt: string
  status: ComplaintStatus
  caseId: string | null
  updates: { at: string; message: string }[]
  provenance: Provenance
}

export type ActivityRecord = {
  id: string
  type: 'batch_commitment' | 'production_event' | 'merkle_root' | 'supply_chain_event' | 'investigation_proposal' | 'human_approval' | 'governance_execution'
  title: string
  at: string
  actor: string
  ensName: string | null
  status: 'confirmed' | 'pending' | 'failed' | 'recorded'
  provenance: Provenance
  chainRef: ChainRef | null
  details: Record<string, string>
}
