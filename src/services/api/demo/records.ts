import type { ActivityEvent, Agent, Complaint, GovernanceState, Investigation, MilkBatch, Overview, ProductionLot, QualityTest, ScanEvent, Shipment } from '../schemas'
import { byId, RETAILERS_BY_DISTRIBUTOR } from './participants'

/** SYNTHETIC supply-chain records for demo mode. Every record is provenance "demo". */

const D = 'demo' as const

export const BATCHES: MilkBatch[] = [
  { id: 'MB-2026-0412', farmerIds: ['FARM-001', 'FARM-002'], collectionCentreId: 'CC-01', volumeLitres: 1850, collectedAt: '2026-12-02T05:40:00+05:30', testIds: ['QT-2026-0912'], status: 'accepted', provenance: D },
  { id: 'MB-2026-0413', farmerIds: ['FARM-003', 'FARM-004'], collectionCentreId: 'CC-02', volumeLitres: 2120, collectedAt: '2026-12-02T05:55:00+05:30', testIds: ['QT-2026-0913'], status: 'accepted', provenance: D },
  { id: 'MB-2026-0414', farmerIds: ['FARM-005', 'FARM-008'], collectionCentreId: 'CC-02', volumeLitres: 1640, collectedAt: '2026-12-02T06:10:00+05:30', testIds: ['QT-2026-0914'], status: 'accepted', provenance: D },
  { id: 'MB-2026-0415', farmerIds: ['FARM-006', 'FARM-007'], collectionCentreId: 'CC-03', volumeLitres: 1980, collectedAt: '2026-12-02T05:35:00+05:30', testIds: ['QT-2026-0915'], status: 'accepted', provenance: D },
  { id: 'MB-2026-0416', farmerIds: ['FARM-001', 'FARM-002'], collectionCentreId: 'CC-01', volumeLitres: 1910, collectedAt: '2026-12-03T05:42:00+05:30', testIds: ['QT-2026-0916'], status: 'accepted', provenance: D },
  { id: 'MB-2026-0417', farmerIds: ['FARM-006'], collectionCentreId: 'CC-03', volumeLitres: 870, collectedAt: '2026-12-03T05:50:00+05:30', testIds: ['QT-2026-0917'], status: 'rejected', provenance: D },
  { id: 'MB-2026-0418', farmerIds: ['FARM-003', 'FARM-005'], collectionCentreId: 'CC-02', volumeLitres: 2050, collectedAt: '2026-12-04T05:48:00+05:30', testIds: ['QT-2026-0918'], status: 'tested', provenance: D },
  { id: 'MB-2026-0419', farmerIds: ['FARM-007', 'FARM-008'], collectionCentreId: 'CC-03', volumeLitres: 1720, collectedAt: '2026-12-04T05:37:00+05:30', testIds: [], status: 'collected', provenance: D },
]

const pass = (name: string, value: string, limit?: string) => ({ name, value, limit, result: 'pass' as const })

export const TESTS: QualityTest[] = BATCHES.filter((b) => b.testIds.length).map((b, i) => ({
  id: b.testIds[0],
  batchId: b.id,
  lab: 'Demo intake laboratory',
  testedAt: b.collectedAt.replace(/T05:\d\d/, 'T07:1' + (i % 6)),
  parameters:
    b.status === 'rejected'
      ? [pass('Fat', '3.1%', '≥ 3.0%'), { name: 'SNF', value: '7.9%', limit: '≥ 8.5%', result: 'fail' }, pass('Adulterant screen (demo panel)', 'Not detected'), pass('Temperature on receipt', '5 °C', '≤ 6 °C')]
      : [pass('Fat', `${(3.0 + (i % 3) * 0.1).toFixed(1)}%`, '≥ 3.0%'), pass('SNF', `${(8.5 + (i % 2) * 0.1).toFixed(1)}%`, '≥ 8.5%'), pass('Adulterant screen (demo panel)', 'Not detected'), pass('Temperature on receipt', '4 °C', '≤ 6 °C')],
  evidenceUri: null,
  evidenceHash: null,
  provenance: D,
}))

export const LOTS: (ProductionLot & { first: number; sizeMl: number; distributors: string[]; days: number })[] = [
  {
    id: 'MC-BLR-2026-001',
    processorId: 'PROC-01',
    inputBatchIds: ['MB-2026-0412', 'MB-2026-0413', 'MB-2026-0415'],
    productName: 'Toned Milk',
    sizeMl: 500,
    packageCount: 12000,
    cartonCount: 500,
    producedAt: '2026-12-02T11:30:00+05:30',
    merkleRoot: null,
    commitment: null,
    reconciliation: { expectedPackages: 12000, identitiesIssued: 12000, shipped: 11520 },
    first: 1,
    distributors: ['DIST-006', 'DIST-009', 'DIST-011'],
    days: 4,
    provenance: D,
  },
  {
    id: 'MC-BLR-2026-002',
    processorId: 'PROC-01',
    inputBatchIds: ['MB-2026-0414', 'MB-2026-0416'],
    productName: 'Full Cream Milk',
    sizeMl: 500,
    packageCount: 8000,
    cartonCount: 334,
    producedAt: '2026-12-03T10:50:00+05:30',
    merkleRoot: null,
    commitment: null,
    reconciliation: { expectedPackages: 8000, identitiesIssued: 8000, shipped: 6480 },
    first: 12001,
    distributors: ['DIST-011', 'DIST-014'],
    days: 4,
    provenance: D,
  },
  {
    id: 'MC-BLR-2026-003',
    processorId: 'PROC-01',
    inputBatchIds: ['MB-2026-0418'],
    productName: 'Double Toned Milk',
    sizeMl: 1000,
    packageCount: 6000,
    cartonCount: 500,
    producedAt: '2026-12-04T12:05:00+05:30',
    merkleRoot: null,
    commitment: null,
    reconciliation: { expectedPackages: 6000, identitiesIssued: 6000, shipped: 0 },
    first: 20001,
    distributors: ['DIST-009'],
    days: 3,
    provenance: D,
  },
]

export const SHIPMENTS: Shipment[] = [
  { id: 'MC-SHP-003318', fromId: 'PROC-01', toId: 'DIST-006', cartonIds: Array.from({ length: 60 }, (_, i) => `MC-CTN-${String(361 + i).padStart(6, '0')}`), dispatchedAt: '2026-12-02T21:10:00+05:30', receivedAt: '2026-12-02T21:50:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-003319', fromId: 'PROC-01', toId: 'DIST-009', cartonIds: Array.from({ length: 60 }, (_, i) => `MC-CTN-${String(421 + i).padStart(6, '0')}`), dispatchedAt: '2026-12-02T21:25:00+05:30', receivedAt: '2026-12-02T22:30:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-003402', fromId: 'PROC-01', toId: 'DIST-011', cartonIds: Array.from({ length: 60 }, (_, i) => `MC-CTN-${String(12601 + i).padStart(6, '0')}`), dispatchedAt: '2026-12-03T20:40:00+05:30', receivedAt: '2026-12-03T22:05:00+05:30', status: 'discrepancy', provenance: D },
  { id: 'MC-SHP-003410', fromId: 'PROC-01', toId: 'DIST-014', cartonIds: Array.from({ length: 72 }, (_, i) => `MC-CTN-${String(12701 + i).padStart(6, '0')}`), dispatchedAt: '2026-12-03T21:00:00+05:30', receivedAt: '2026-12-03T22:40:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-004101', fromId: 'DIST-006', toId: 'RTL-0231', cartonIds: ['MC-CTN-000372', 'MC-CTN-000375'], dispatchedAt: '2026-12-03T04:40:00+05:30', receivedAt: '2026-12-03T05:20:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-004102', fromId: 'DIST-009', toId: 'RTL-0311', cartonIds: ['MC-CTN-000185', 'MC-CTN-000188'], dispatchedAt: '2026-12-03T04:55:00+05:30', receivedAt: '2026-12-03T05:35:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-004130', fromId: 'DIST-014', toId: 'RTL-0520', cartonIds: ['MC-CTN-012702', 'MC-CTN-012703', 'MC-CTN-012704'], dispatchedAt: '2026-12-04T04:30:00+05:30', receivedAt: '2026-12-04T05:10:00+05:30', status: 'received', provenance: D },
  { id: 'MC-SHP-004131', fromId: 'DIST-014', toId: 'RTL-0522', cartonIds: ['MC-CTN-012705', 'MC-CTN-012706'], dispatchedAt: '2026-12-04T04:45:00+05:30', receivedAt: null, status: 'in_transit', provenance: D },
]

/** Genuine lot-001 identities that were copied onto counterfeit packs in the demo scenario. */
export const CLONED: Record<string, { realRetailer: string }> = {
  'MC-PKG-004417': { realRetailer: 'RTL-0311' },
  'MC-PKG-004418': { realRetailer: 'RTL-0311' },
  'MC-PKG-004421': { realRetailer: 'RTL-0311' },
}

export const REVOKED: Record<string, string> = {
  'MC-PKG-013377': 'Identity revoked after the carton was reported damaged in transit. The package should not be on sale.',
}

const INV001_OUTLETS = RETAILERS_BY_DISTRIBUTOR['DIST-014']

export const INV001_SCANS: ScanEvent[] = Array.from({ length: 17 }, (_, i) => {
  const outlet = byId(INV001_OUTLETS[i % 8])!
  const pkg = Object.keys(CLONED)[i % 3]
  const jitter = ((i * 37) % 11) / 4000
  const h = 7 + Math.floor(i / 2)
  return {
    id: `SCN-${String(88100 + i)}`,
    packageId: pkg,
    at: `2026-12-04T${String(h).padStart(2, '0')}:${String((i * 13) % 60).padStart(2, '0')}:00+05:30`,
    location: { lat: outlet.location.lat + jitter, lng: outlet.location.lng - jitter, area: outlet.location.area },
    onRecordedRoute: false,
  }
})

const complaint = (n: number, pkg: string, category: Complaint['category'], area: string, caseId: string | null, status: Complaint['status'], at: string): Complaint => ({
  id: `CMP-${String(5000 + n)}`,
  reference: `MC-RPT-${String(5000 + n)}`,
  packageId: pkg,
  batchId: pkg === 'MC-PKG-012988' || pkg === 'MC-PKG-013104' ? 'MC-BLR-2026-002' : 'MC-BLR-2026-001',
  productName: pkg === 'MC-PKG-012988' || pkg === 'MC-PKG-013104' ? 'Full Cream Milk — 500 ml' : 'Toned Milk — 500 ml',
  category,
  submittedAt: at,
  status,
  investigationStatus: caseId ? (status === 'resolved' ? 'closed' : 'open') : 'none',
  caseId,
  updates: [{ at, message: `Report received from ${area}.` }, ...(caseId ? [{ at: at.replace(/T(\d\d)/, (_, h) => `T${String(Math.min(23, +h + 2)).padStart(2, '0')}`), message: `Linked to investigation ${caseId}.` }] : [])],
  provenance: D,
})

export const COMPLAINTS: Complaint[] = [
  complaint(1, 'MC-PKG-004417', 'duplicate_qr', 'Electronic City', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T09:12:00+05:30'),
  complaint(2, 'MC-PKG-004417', 'suspicious_quality', 'Bommasandra', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T09:40:00+05:30'),
  complaint(3, 'MC-PKG-004418', 'suspicious_identity', 'HSR Layout', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T10:05:00+05:30'),
  complaint(4, 'MC-PKG-004418', 'packaging_tampering', 'Hosa Road', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T10:31:00+05:30'),
  complaint(5, 'MC-PKG-004421', 'duplicate_qr', 'Begur', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T11:02:00+05:30'),
  complaint(6, 'MC-PKG-004421', 'product_mismatch', 'Electronic City', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T11:45:00+05:30'),
  complaint(7, 'MC-PKG-004417', 'suspicious_quality', 'Sarjapur Road', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T12:20:00+05:30'),
  complaint(8, 'MC-PKG-004418', 'duplicate_qr', 'Silk Board', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T13:05:00+05:30'),
  complaint(9, 'MC-PKG-004421', 'suspicious_identity', 'Bellandur', 'MC-INV-001', 'linked_to_investigation', '2026-12-04T13:48:00+05:30'),
  complaint(10, 'MC-PKG-012988', 'other', 'Whitefield', 'MC-INV-002', 'under_review', '2026-12-04T08:15:00+05:30'),
  complaint(11, 'MC-PKG-013104', 'product_mismatch', 'Indiranagar', 'MC-INV-002', 'under_review', '2026-12-04T09:30:00+05:30'),
  complaint(12, 'MC-PKG-006120', 'duplicate_qr', 'Jayanagar', 'MC-INV-003', 'resolved', '2026-12-03T19:20:00+05:30'),
  complaint(13, 'MC-PKG-013220', 'packaging_tampering', 'Marathahalli', 'MC-INV-004', 'under_review', '2026-12-04T17:05:00+05:30'),
  complaint(14, 'MC-PKG-013231', 'packaging_tampering', 'Marathahalli', 'MC-INV-004', 'under_review', '2026-12-04T17:40:00+05:30'),
  complaint(15, 'MC-PKG-013245', 'packaging_tampering', 'Marathahalli', 'MC-INV-004', 'under_review', '2026-12-04T18:10:00+05:30'),
]

export const INVESTIGATIONS: Investigation[] = [
  {
    caseId: 'MC-INV-001',
    risk: 'high',
    status: 'under_review',
    title: 'Cloned lot-001 identities in DIST-014 outlets',
    region: 'Bengaluru South-East',
    suspectedDistributorId: 'DIST-014',
    batchIds: ['MC-BLR-2026-001', 'MC-BLR-2026-002'],
    duplicateEvents: 17,
    complaintCount: 9,
    affectedRetailerIds: INV001_OUTLETS,
    openedAt: '2026-12-04T10:20:00+05:30',
    summary:
      'Three genuine identities from lot MC-BLR-2026-001, recorded as delivered to RTL-0311 in Jayanagar, were scanned 17 times at eight outlets supplied by DIST-014. None of those outlets received lot-001 cartons. Nine consumer reports from the same outlets describe duplicate codes, unusual taste or tampered seals.',
    reasoning: [
      'Packages MC-PKG-004417, -004418 and -004421 have one recorded custody path: PROC-01 → DIST-009 → RTL-0311 (Jayanagar).',
      'All 17 later scans occurred at eight outlets supplied only by DIST-014, between 07:00 and 15:00 on the same day.',
      'DIST-014 received lot MC-BLR-2026-002 only. No lot-001 carton was recorded at DIST-014 or its outlets.',
      'Scan spread across eight outlets within eight hours is inconsistent with three physical packages.',
      'Nine independent consumer reports from the same outlets corroborate the pattern.',
      'Family rescans were considered and ruled out: scans came from different outlets, not one household.',
    ],
    evidence: [
      { id: 'EV-1', kind: 'Scan cluster', description: '17 duplicate scans of 3 identities across 8 outlets', provenance: D },
      { id: 'EV-2', kind: 'Custody record', description: 'Lot-001 cartons MC-CTN-000185/188 delivered to RTL-0311 via MC-SHP-004102', provenance: D },
      { id: 'EV-3', kind: 'Distribution record', description: 'DIST-014 inbound shipments contain only lot MC-BLR-2026-002', provenance: D },
      { id: 'EV-4', kind: 'Consumer reports', description: '9 reports, MC-RPT-5001 to MC-RPT-5009', provenance: D },
    ],
    recommendations: [
      { id: 'REC-1', action: 'Prioritise physical inspection and sample verification at DIST-014 and its eight linked outlets.', rationale: 'Highest concentration of off-route scans and complaints.', requiresApproval: true, proposalId: 'GP-001' },
      { id: 'REC-2', action: 'Flag identities MC-PKG-004417, -004418 and -004421 as suspicious in consumer verification.', rationale: 'Warn shoppers who scan copied codes.', requiresApproval: true, proposalId: 'GP-002' },
      { id: 'REC-3', action: 'Request DIST-014 stock and dispatch records for 3–4 December.', rationale: 'Reconcile recorded movement with physical stock.', requiresApproval: false, proposalId: null },
    ],
    humanReview: { status: 'awaiting_review', reviewer: null, decidedAt: null, note: null },
    scanEvents: INV001_SCANS,
    complaintIds: COMPLAINTS.filter((c) => c.caseId === 'MC-INV-001').map((c) => c.id),
    movements: [
      { shipmentId: 'MC-SHP-003319', fromId: 'PROC-01', toId: 'DIST-009', at: '2026-12-02T21:25:00+05:30', note: 'Lot 001 cartons incl. MC-CTN-000185/188' },
      { shipmentId: 'MC-SHP-004102', fromId: 'DIST-009', toId: 'RTL-0311', at: '2026-12-03T04:55:00+05:30', note: 'Cartons carrying the copied identities' },
      { shipmentId: 'MC-SHP-003410', fromId: 'PROC-01', toId: 'DIST-014', at: '2026-12-03T21:00:00+05:30', note: 'Lot 002 only' },
      { shipmentId: 'MC-SHP-004130', fromId: 'DIST-014', toId: 'RTL-0520', at: '2026-12-04T04:30:00+05:30', note: null },
      { shipmentId: 'MC-SHP-004131', fromId: 'DIST-014', toId: 'RTL-0522', at: '2026-12-04T04:45:00+05:30', note: 'Still in transit' },
    ],
    provenance: D,
  },
  {
    caseId: 'MC-INV-002',
    risk: 'medium',
    status: 'open',
    title: 'Carton shortfall on shipment MC-SHP-003402',
    region: 'Bengaluru East',
    suspectedDistributorId: 'DIST-011',
    batchIds: ['MC-BLR-2026-002'],
    duplicateEvents: 0,
    complaintCount: 2,
    affectedRetailerIds: ['RTL-0405', 'RTL-0406'],
    openedAt: '2026-12-04T07:50:00+05:30',
    summary: 'DIST-011 confirmed receipt of 58 of 60 cartons. Two consumer reports from its outlets mention products that did not match the label.',
    reasoning: ['Receipt confirmation lists 58 cartons against 60 dispatched.', 'The two missing carton identities have not been scanned anywhere since dispatch.', 'Two product-mismatch reports came from outlets supplied by DIST-011.'],
    evidence: [
      { id: 'EV-5', kind: 'Custody record', description: 'MC-SHP-003402: 60 dispatched, 58 received', provenance: D },
      { id: 'EV-6', kind: 'Consumer reports', description: 'MC-RPT-5010, MC-RPT-5011', provenance: D },
    ],
    recommendations: [{ id: 'REC-4', action: 'Ask DIST-011 to reconcile the shortfall and confirm the location of the two cartons.', rationale: 'Shortfall is small and may be a recording error.', requiresApproval: false, proposalId: null }],
    humanReview: { status: 'in_review', reviewer: 'Demo officer', decidedAt: null, note: null },
    scanEvents: [],
    complaintIds: ['CMP-5010', 'CMP-5011'],
    movements: [{ shipmentId: 'MC-SHP-003402', fromId: 'PROC-01', toId: 'DIST-011', at: '2026-12-03T20:40:00+05:30', note: '2 cartons unaccounted for' }],
    provenance: D,
  },
  {
    caseId: 'MC-INV-003',
    risk: 'low',
    status: 'resolved',
    title: 'Repeated scans of one package in Jayanagar',
    region: 'Bengaluru South',
    suspectedDistributorId: null,
    batchIds: ['MC-BLR-2026-001'],
    duplicateEvents: 4,
    complaintCount: 1,
    affectedRetailerIds: ['RTL-0311'],
    openedAt: '2026-12-03T19:40:00+05:30',
    summary: 'One package was scanned four times within ten minutes at a single location near its recorded retailer. Consistent with a household rescanning a genuine product.',
    reasoning: ['All four scans were within 150 m of each other.', 'The location matches the recorded retailer area.', 'No other identities from the carton showed anomalies.'],
    evidence: [{ id: 'EV-7', kind: 'Scan cluster', description: '4 scans, one location, 10 minutes', provenance: D }],
    recommendations: [{ id: 'REC-5', action: 'No action. Close as benign repeated scans.', rationale: 'A repeated scan alone does not indicate counterfeiting.', requiresApproval: false, proposalId: null }],
    humanReview: { status: 'approved', reviewer: 'Demo officer', decidedAt: '2026-12-04T09:00:00+05:30', note: 'Agreed. Benign.' },
    scanEvents: [],
    complaintIds: ['CMP-5012'],
    movements: [],
    provenance: D,
  },
  {
    caseId: 'MC-INV-004',
    risk: 'medium',
    status: 'open',
    title: 'Packaging-tampering reports at RTL-0407',
    region: 'Bengaluru East',
    suspectedDistributorId: null,
    batchIds: ['MC-BLR-2026-002'],
    duplicateEvents: 0,
    complaintCount: 3,
    affectedRetailerIds: ['RTL-0407'],
    openedAt: '2026-12-04T18:20:00+05:30',
    summary: 'Three reports in one evening describe re-sealed pouches bought at the same outlet. Identities are genuine and were not duplicated.',
    reasoning: ['Identities verify and follow the recorded route.', 'All three reports name the same outlet within 90 minutes.', 'Pattern suggests handling at the outlet rather than counterfeit identities.'],
    evidence: [{ id: 'EV-8', kind: 'Consumer reports', description: 'MC-RPT-5013 to MC-RPT-5015', provenance: D }],
    recommendations: [{ id: 'REC-6', action: 'Recommend a sample check at RTL-0407.', rationale: 'Localised tampering reports.', requiresApproval: true, proposalId: 'GP-003' }],
    humanReview: { status: 'awaiting_review', reviewer: null, decidedAt: null, note: null },
    scanEvents: [],
    complaintIds: ['CMP-5013', 'CMP-5014', 'CMP-5015'],
    movements: [],
    provenance: D,
  },
]

export const AGENTS: Agent[] = [
  {
    id: 'agent-investigator',
    ensName: 'investigator.milkchain.eth',
    role: 'Master Investigation Agent',
    description: 'Correlates duplicate identities, scan geography, complaints and distribution records into investigation cases for human review.',
    capabilities: ['Monitor identity events', 'Correlate complaints', 'Detect geographical clusters', 'Identify affected batches', 'Generate evidence-backed reports', 'Recommend inspection locations'],
    mcpEndpoint: null,
    account: null,
    registryId: null,
    chainId: 11155111,
    status: 'unknown',
    lastActiveAt: null,
    registered: false,
    provenance: D,
  },
  {
    id: 'agent-processor',
    ensName: 'processor.milkchain.eth',
    role: 'Processor Agent',
    description: 'Records production lots, issues package identities and commits lot Merkle roots through the governed account.',
    capabilities: ['Accept tested batches', 'Create production lots', 'Issue package identities', 'Aggregate cartons', 'Commit batch roots'],
    mcpEndpoint: null,
    account: null,
    registryId: null,
    chainId: 11155111,
    status: 'unknown',
    lastActiveAt: null,
    registered: false,
    provenance: D,
  },
  {
    id: 'agent-distributor',
    ensName: 'distributor.milkchain.eth',
    role: 'Distributor Agent',
    description: 'Confirms carton receipt and dispatch, keeping recorded custody aligned with physical stock.',
    capabilities: ['Confirm shipment receipt', 'Record dispatch to retailers', 'Report discrepancies'],
    mcpEndpoint: null,
    account: null,
    registryId: null,
    chainId: 11155111,
    status: 'unknown',
    lastActiveAt: null,
    registered: false,
    provenance: D,
  },
  {
    id: 'agent-retailer',
    ensName: 'retailer.milkchain.eth',
    role: 'Retailer Agent',
    description: 'Verifies incoming cartons at the shop and records retail receipt.',
    capabilities: ['Verify cartons on receipt', 'Record retail stock', 'Flag suspicious stock'],
    mcpEndpoint: null,
    account: null,
    registryId: null,
    chainId: 11155111,
    status: 'unknown',
    lastActiveAt: null,
    registered: false,
    provenance: D,
  },
]

export const GOVERNANCE: GovernanceState = {
  governedAccount: null,
  chainId: 11155111,
  roles: [
    { role: 'Owner', holders: [] },
    { role: 'Broadcaster', holders: [] },
    { role: 'Recovery', holders: [] },
  ],
  allowedOperations: [
    { operation: 'commitBatchRoot', allowedRoles: ['processor'] },
    { operation: 'revokePackageIdentity', allowedRoles: ['processor', 'food_safety_officer'] },
    { operation: 'flagIdentitySuspicious', allowedRoles: ['food_safety_officer'] },
    { operation: 'approveInspection', allowedRoles: ['food_safety_officer'] },
  ],
  proposals: [
    {
      id: 'GP-001',
      onchainId: null,
      caseId: 'MC-INV-001',
      action: 'Prioritise physical inspection and sample verification at DIST-014 and 8 linked outlets',
      riskExplanation: '17 off-route scans of 3 cloned identities and 9 corroborating consumer reports.',
      evidenceRefs: ['EV-1', 'EV-2', 'EV-3', 'EV-4'],
      distributorId: 'DIST-014',
      batchIds: ['MC-BLR-2026-001', 'MC-BLR-2026-002'],
      requiredApproval: '1 food safety officer',
      proposedBy: 'investigator.milkchain.eth',
      proposedAt: '2026-12-04T14:05:00+05:30',
      status: 'pending',
      chainRef: null,
      provenance: D,
    },
    {
      id: 'GP-002',
      onchainId: null,
      caseId: 'MC-INV-001',
      action: 'Flag MC-PKG-004417, -004418, -004421 as suspicious identities',
      riskExplanation: 'Shoppers scanning copied codes should see a warning.',
      evidenceRefs: ['EV-1'],
      distributorId: 'DIST-014',
      batchIds: ['MC-BLR-2026-001'],
      requiredApproval: '1 food safety officer',
      proposedBy: 'investigator.milkchain.eth',
      proposedAt: '2026-12-04T14:06:00+05:30',
      status: 'pending',
      chainRef: null,
      provenance: D,
    },
    {
      id: 'GP-003',
      onchainId: null,
      caseId: 'MC-INV-004',
      action: 'Sample check at RTL-0407',
      riskExplanation: 'Three tampering reports at one outlet in one evening.',
      evidenceRefs: ['EV-8'],
      distributorId: null,
      batchIds: ['MC-BLR-2026-002'],
      requiredApproval: '1 food safety officer',
      proposedBy: 'investigator.milkchain.eth',
      proposedAt: '2026-12-04T18:30:00+05:30',
      status: 'pending',
      chainRef: null,
      provenance: D,
    },
    {
      id: 'GP-000',
      onchainId: null,
      caseId: 'MC-INV-003',
      action: 'Close MC-INV-003 with no action',
      riskExplanation: 'Benign household rescans.',
      evidenceRefs: ['EV-7'],
      distributorId: null,
      batchIds: ['MC-BLR-2026-001'],
      requiredApproval: '1 food safety officer',
      proposedBy: 'investigator.milkchain.eth',
      proposedAt: '2026-12-03T20:00:00+05:30',
      status: 'approved',
      chainRef: null,
      provenance: D,
    },
  ],
  executions: [
    { id: 'EX-1', operation: 'commitBatchRoot(MC-BLR-2026-001)', actorRole: 'processor', actor: 'processor.milkchain.eth', outcome: 'executed', reason: null, at: '2026-12-02T12:10:00+05:30', chainRef: null, provenance: D },
    { id: 'EX-2', operation: 'commitBatchRoot(MC-BLR-2026-001)', actorRole: 'distributor', actor: 'distributor.milkchain.eth', outcome: 'rejected_by_policy', reason: 'Role "distributor" is not permitted to call commitBatchRoot.', at: '2026-12-04T15:22:00+05:30', chainRef: null, provenance: D },
  ],
  provenance: D,
}

export const ACTIVITY: ActivityEvent[] = [
  { id: 'AC-1', type: 'production_event', title: 'Lot MC-BLR-2026-001 produced (12,000 packages)', at: '2026-12-02T11:30:00+05:30', actor: 'PROC-01', ensName: 'processor.milkchain.eth', status: 'recorded', provenance: D, chainRef: null, details: { lot: 'MC-BLR-2026-001' } },
  { id: 'AC-2', type: 'merkle_root', title: 'Merkle root computed for MC-BLR-2026-001', at: '2026-12-02T12:02:00+05:30', actor: 'PROC-01', ensName: 'processor.milkchain.eth', status: 'recorded', provenance: D, chainRef: null, details: { leaves: '12000' } },
  { id: 'AC-3', type: 'batch_commitment', title: 'Batch root commitment for MC-BLR-2026-001', at: '2026-12-02T12:10:00+05:30', actor: 'PROC-01', ensName: 'processor.milkchain.eth', status: 'recorded', provenance: D, chainRef: null, details: { lot: 'MC-BLR-2026-001' } },
  { id: 'AC-4', type: 'supply_chain_event', title: 'MC-SHP-003319 received by DIST-009', at: '2026-12-02T22:30:00+05:30', actor: 'DIST-009', ensName: null, status: 'recorded', provenance: D, chainRef: null, details: { cartons: '60' } },
  { id: 'AC-5', type: 'supply_chain_event', title: 'MC-SHP-003402 received with discrepancy (58/60)', at: '2026-12-03T22:05:00+05:30', actor: 'DIST-011', ensName: null, status: 'recorded', provenance: D, chainRef: null, details: { cartons: '58/60' } },
  { id: 'AC-6', type: 'investigation_proposal', title: 'GP-001 proposed for MC-INV-001', at: '2026-12-04T14:05:00+05:30', actor: 'Master Investigation Agent', ensName: 'investigator.milkchain.eth', status: 'pending', provenance: D, chainRef: null, details: { case: 'MC-INV-001' } },
  { id: 'AC-7', type: 'governance_execution', title: 'Distributor commitBatchRoot rejected by policy', at: '2026-12-04T15:22:00+05:30', actor: 'DIST-014', ensName: 'distributor.milkchain.eth', status: 'failed', provenance: D, chainRef: null, details: { reason: 'role not permitted' } },
  { id: 'AC-8', type: 'human_approval', title: 'GP-000 approved: close MC-INV-003', at: '2026-12-04T09:00:00+05:30', actor: 'Demo officer', ensName: null, status: 'recorded', provenance: D, chainRef: null, details: { case: 'MC-INV-003' } },
]

/** Seeded series so charts are stable between reloads. */
function series(days: number, f: (i: number) => Record<string, number>) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10, 21 + i))
    return { date: d.toISOString().slice(0, 10), ...f(i) }
  })
}

export const OVERVIEW: Overview = {
  metrics: {
    verificationEvents: 3412,
    registeredIdentities: LOTS.reduce((s, l) => s + l.packageCount, 0),
    suspiciousDuplicates: 17,
    complaints: COMPLAINTS.length,
    openInvestigations: INVESTIGATIONS.filter((i) => i.status !== 'resolved').length,
    highRiskClusters: 1,
  },
  duplicateActivity: series(14, (i) => ({ scans: 140 + ((i * 53) % 90) + i * 9, duplicates: i < 12 ? (i * 7) % 3 : i === 12 ? 4 : 17 })) as Overview['duplicateActivity'],
  complaintsByRegion: [
    { region: 'South-East', complaints: 9 },
    { region: 'East', complaints: 5 },
    { region: 'South', complaints: 1 },
    { region: 'North', complaints: 0 },
    { region: 'West', complaints: 0 },
  ],
  suspiciousDistribution: series(14, (i) => ({ events: i < 11 ? (i * 5) % 2 : [2, 3, 6][i - 11] })) as Overview['suspiciousDistribution'],
  retailerClusters: [
    { retailerId: 'RTL-0520', name: 'Demo Retailer 0520', area: 'Electronic City', anomalies: 4, complaints: 2 },
    { retailerId: 'RTL-0526', name: 'Demo Retailer 0526', area: 'Hosa Road', anomalies: 3, complaints: 1 },
    { retailerId: 'RTL-0522', name: 'Demo Retailer 0522', area: 'HSR Layout', anomalies: 2, complaints: 1 },
    { retailerId: 'RTL-0521', name: 'Demo Retailer 0521', area: 'Bommasandra', anomalies: 2, complaints: 1 },
    { retailerId: 'RTL-0407', name: 'Demo Retailer 0407', area: 'Marathahalli', anomalies: 0, complaints: 3 },
    { retailerId: 'RTL-0525', name: 'Demo Retailer 0525', area: 'Begur', anomalies: 2, complaints: 1 },
  ],
  investigationStatus: [
    { status: 'Open', count: INVESTIGATIONS.filter((i) => i.status === 'open').length },
    { status: 'Under review', count: INVESTIGATIONS.filter((i) => i.status === 'under_review').length },
    { status: 'Resolved', count: INVESTIGATIONS.filter((i) => i.status === 'resolved').length },
  ],
  relatedBatches: [
    { batchId: 'MC-BLR-2026-001', cases: 2, duplicates: 21 },
    { batchId: 'MC-BLR-2026-002', cases: 3, duplicates: 0 },
    { batchId: 'MC-BLR-2026-003', cases: 0, duplicates: 0 },
  ],
  provenance: D,
}
