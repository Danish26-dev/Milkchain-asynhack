import type { Participant, Role } from '../schemas'

/**
 * SYNTHETIC participants for demo mode. Locations are approximate Bengaluru
 * locality centres; every participant is fictional and marked simulated.
 * No relation to KMF, Nandini or any real business.
 */
type Seed = [id: string, role: Role, name: string, area: string, lat: number, lng: number, extra?: Partial<Participant>]

const SEEDS: Seed[] = [
  ['FARM-001', 'farmer', 'Demo Farmer 01', 'Hoskote', 13.0707, 77.7982],
  ['FARM-002', 'farmer', 'Demo Farmer 02', 'Hoskote', 13.0921, 77.8213],
  ['FARM-003', 'farmer', 'Demo Farmer 03', 'Devanahalli', 13.2437, 77.712],
  ['FARM-004', 'farmer', 'Demo Farmer 04', 'Doddaballapur', 13.2957, 77.538],
  ['FARM-005', 'farmer', 'Demo Farmer 05', 'Hesaraghatta', 13.138, 77.48],
  ['FARM-006', 'farmer', 'Demo Farmer 06', 'Anekal', 12.7111, 77.6956],
  ['FARM-007', 'farmer', 'Demo Farmer 07', 'Anekal', 12.7365, 77.6602],
  ['FARM-008', 'farmer', 'Demo Farmer 08', 'Nelamangala', 13.0977, 77.3935],
  ['CC-01', 'collection_centre', 'Demo Collection Centre · Hoskote', 'Hoskote', 13.0645, 77.785],
  ['CC-02', 'collection_centre', 'Demo Collection Centre · Doddaballapur', 'Doddaballapur', 13.2784, 77.5441],
  ['CC-03', 'collection_centre', 'Demo Collection Centre · Anekal', 'Anekal', 12.7203, 77.6825],
  ['PROC-01', 'processor', 'Registered Demo Processor', 'Peenya', 13.033, 77.514, { ensName: 'processor.milkchain.eth' }],
  ['DIST-006', 'distributor', 'Demo Distributor 006', 'Yeshwanthpur', 13.0285, 77.5401],
  ['DIST-009', 'distributor', 'Demo Distributor 009', 'Koramangala', 12.9352, 77.6245],
  ['DIST-011', 'distributor', 'Demo Distributor 011', 'KR Puram', 13.0076, 77.695, { risk: 'medium', riskSignals: ['Received 58 of 60 cartons on MC-SHP-003402'] }],
  [
    'DIST-014',
    'distributor',
    'Demo Distributor 014',
    'Electronic City',
    12.8452,
    77.6602,
    { risk: 'high', riskSignals: ['17 duplicate identity events at linked outlets', 'Lot MC-BLR-2026-001 identities scanned outside recorded route'] },
  ],
  ['RTL-0231', 'retailer', 'Demo Retailer 0231', 'Malleshwaram', 13.0035, 77.5647],
  ['RTL-0232', 'retailer', 'Demo Retailer 0232', 'Rajajinagar', 12.991, 77.555],
  ['RTL-0233', 'retailer', 'Demo Retailer 0233', 'Hebbal', 13.0358, 77.597],
  ['RTL-0310', 'retailer', 'Demo Retailer 0310', 'Koramangala', 12.9279, 77.6271],
  ['RTL-0311', 'retailer', 'Demo Retailer 0311', 'Jayanagar', 12.9308, 77.5838],
  ['RTL-0312', 'retailer', 'Demo Retailer 0312', 'BTM Layout', 12.9166, 77.6101],
  ['RTL-0405', 'retailer', 'Demo Retailer 0405', 'Indiranagar', 12.9784, 77.6408],
  ['RTL-0406', 'retailer', 'Demo Retailer 0406', 'Whitefield', 12.9698, 77.75],
  ['RTL-0407', 'retailer', 'Demo Retailer 0407', 'Marathahalli', 12.9569, 77.7011, { risk: 'medium', riskSignals: ['3 packaging-tampering complaints'] }],
  ['RTL-0520', 'retailer', 'Demo Retailer 0520', 'Electronic City', 12.8399, 77.677, { risk: 'high', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0521', 'retailer', 'Demo Retailer 0521', 'Bommasandra', 12.8166, 77.699, { risk: 'high', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0522', 'retailer', 'Demo Retailer 0522', 'HSR Layout', 12.9116, 77.6474, { risk: 'high', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0523', 'retailer', 'Demo Retailer 0523', 'Bellandur', 12.9256, 77.6762, { risk: 'medium', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0524', 'retailer', 'Demo Retailer 0524', 'Sarjapur Road', 12.901, 77.685, { risk: 'medium', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0525', 'retailer', 'Demo Retailer 0525', 'Begur', 12.876, 77.63, { risk: 'medium', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0526', 'retailer', 'Demo Retailer 0526', 'Hosa Road', 12.879, 77.663, { risk: 'high', riskSignals: ['Duplicate identity scans'] }],
  ['RTL-0527', 'retailer', 'Demo Retailer 0527', 'Silk Board', 12.9177, 77.6233, { risk: 'medium', riskSignals: ['Duplicate identity scans'] }],
]

export const RETAILERS_BY_DISTRIBUTOR: Record<string, string[]> = {
  'DIST-006': ['RTL-0231', 'RTL-0232', 'RTL-0233'],
  'DIST-009': ['RTL-0310', 'RTL-0311', 'RTL-0312'],
  'DIST-011': ['RTL-0405', 'RTL-0406', 'RTL-0407'],
  'DIST-014': ['RTL-0520', 'RTL-0521', 'RTL-0522', 'RTL-0523', 'RTL-0524', 'RTL-0525', 'RTL-0526', 'RTL-0527'],
}

const INVENTORY: Record<string, { cartons: number; packages: number }> = {
  'PROC-01': { cartons: 210, packages: 5040 },
  'DIST-006': { cartons: 64, packages: 1536 },
  'DIST-009': { cartons: 58, packages: 1392 },
  'DIST-011': { cartons: 41, packages: 984 },
  'DIST-014': { cartons: 72, packages: 1728 },
}

const RELATED: Record<string, string[]> = {
  'PROC-01': ['MC-BLR-2026-001', 'MC-BLR-2026-002', 'MC-BLR-2026-003'],
  'DIST-006': ['MC-BLR-2026-001'],
  'DIST-009': ['MC-BLR-2026-001', 'MC-BLR-2026-003'],
  'DIST-011': ['MC-BLR-2026-001', 'MC-BLR-2026-002'],
  'DIST-014': ['MC-BLR-2026-002', 'MC-BLR-2026-001'],
}

export const PARTICIPANTS: Participant[] = SEEDS.map(([id, role, name, area, lat, lng, extra]) => ({
  id,
  role,
  name,
  ensName: null,
  walletAddress: null,
  location: { lat, lng, area },
  simulated: true,
  risk: 'none',
  riskSignals: [],
  inventory: INVENTORY[id] ?? (role === 'retailer' ? { cartons: 3 + (id.charCodeAt(7) % 5), packages: 72 + (id.charCodeAt(7) % 5) * 24 } : null),
  relatedBatchIds: RELATED[id] ?? [],
  ...extra,
}))

export const byId = (id: string) => PARTICIPANTS.find((p) => p.id === id)
export const nameOf = (id: string | null | undefined) => (id ? byId(id)?.name ?? id : '—')
