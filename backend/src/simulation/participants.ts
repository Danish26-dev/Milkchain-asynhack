import type { Participant, Role } from '../domain/types.ts'

/**
 * Simulated Bengaluru dairy participants. Coordinates are approximate locality centres.
 * Everything here is fictional: no relation to KMF, Nandini, FSSAI or any real business.
 *
 * Counts follow the project brief: 6 farmers, 2 collection centres, 1 processor,
 * 3 distributors, 12 retailers (the Master Investigator agent is not a supply-chain participant).
 */
type Seed = [id: string, role: Role, name: string, area: string, lat: number, lng: number, extra?: { ens?: string; distributorId?: string }]

const SEEDS: Seed[] = [
  ['FARM-001', 'farmer', 'Demo Farmer 01', 'Hoskote', 13.0707, 77.7982],
  ['FARM-002', 'farmer', 'Demo Farmer 02', 'Hoskote', 13.0921, 77.8213],
  ['FARM-003', 'farmer', 'Demo Farmer 03', 'Devanahalli', 13.2437, 77.712],
  ['FARM-004', 'farmer', 'Demo Farmer 04', 'Doddaballapur', 13.2957, 77.538],
  ['FARM-005', 'farmer', 'Demo Farmer 05', 'Hesaraghatta', 13.138, 77.48],
  ['FARM-006', 'farmer', 'Demo Farmer 06', 'Anekal', 12.7111, 77.6956],

  ['CC-01', 'collection_centre', 'Demo Collection Centre · Hoskote', 'Hoskote', 13.0645, 77.785],
  ['CC-02', 'collection_centre', 'Demo Collection Centre · Doddaballapur', 'Doddaballapur', 13.2784, 77.5441],

  ['PROC-01', 'processor', 'Registered Demo Processor', 'Peenya', 13.033, 77.514, { ens: 'processor.milkchain.eth' }],

  ['DIST-006', 'distributor', 'Demo Distributor 006', 'Yeshwanthpur', 13.0285, 77.5401, { ens: 'distributor.milkchain.eth' }],
  ['DIST-009', 'distributor', 'Demo Distributor 009', 'Koramangala', 12.9352, 77.6245],
  ['DIST-014', 'distributor', 'Demo Distributor 014', 'Electronic City', 12.8452, 77.6602],

  ['RTL-0231', 'retailer', 'Demo Retailer 0231', 'Malleshwaram', 13.0035, 77.5647, { distributorId: 'DIST-006' }],
  ['RTL-0232', 'retailer', 'Demo Retailer 0232', 'Rajajinagar', 12.991, 77.555, { distributorId: 'DIST-006' }],
  ['RTL-0233', 'retailer', 'Demo Retailer 0233', 'Hebbal', 13.0358, 77.597, { distributorId: 'DIST-006' }],
  ['RTL-0310', 'retailer', 'Demo Retailer 0310', 'Koramangala', 12.9279, 77.6271, { distributorId: 'DIST-009' }],
  ['RTL-0311', 'retailer', 'Demo Retailer 0311', 'Jayanagar', 12.9308, 77.5838, { distributorId: 'DIST-009' }],
  ['RTL-0312', 'retailer', 'Demo Retailer 0312', 'BTM Layout', 12.9166, 77.6101, { distributorId: 'DIST-009' }],
  ['RTL-0520', 'retailer', 'Demo Retailer 0520', 'Electronic City', 12.8399, 77.677, { distributorId: 'DIST-014' }],
  ['RTL-0521', 'retailer', 'Demo Retailer 0521', 'Bommasandra', 12.8166, 77.699, { distributorId: 'DIST-014' }],
  ['RTL-0522', 'retailer', 'Demo Retailer 0522', 'HSR Layout', 12.9116, 77.6474, { distributorId: 'DIST-014' }],
  ['RTL-0523', 'retailer', 'Demo Retailer 0523', 'Bellandur', 12.9256, 77.6762, { distributorId: 'DIST-014' }],
  ['RTL-0524', 'retailer', 'Demo Retailer 0524', 'Sarjapur Road', 12.901, 77.685, { distributorId: 'DIST-014' }],
  ['RTL-0525', 'retailer', 'Demo Retailer 0525', 'Begur', 12.876, 77.63, { distributorId: 'DIST-014' }],
]

export const PARTICIPANTS: Participant[] = SEEDS.map(([id, role, name, area, lat, lng, extra]) => ({
  id,
  role,
  name,
  location: { lat, lng, area },
  ensName: extra?.ens ?? null,
  walletAddress: null,
  simulated: true as const,
  distributorId: extra?.distributorId ?? null,
}))

export const PROCESSOR_ID = 'PROC-01'
