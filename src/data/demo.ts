/**
 * Synthetic demonstration data for the landing page.
 * None of these records describe real products, businesses, people or deployments.
 */

export const DEMO_PRODUCT = {
  product: 'Toned Milk — 500 ml',
  packageId: 'MC-PKG-008912',
  batchId: 'MC-BLR-2026-001',
  processor: 'Registered demo processor',
  status: 'Verified Product Identity',
}

export type JourneyStage = {
  id: string
  title: string
  time: string
  place: string
  meta: { label: string; value: string }[]
}

export const DEMO_JOURNEY: JourneyStage[] = [
  {
    id: 'collection',
    title: 'Collection Centre',
    time: 'Day 1 · 05:40',
    place: 'Demo collection centre, Hoskote',
    meta: [
      { label: 'Record', value: 'MC-COL-2026-0417' },
      { label: 'Volume received', value: '1,850 L (pooled)' },
      { label: 'Chilled to', value: '4 °C' },
      { label: 'Source', value: 'Registered member farmers (synthetic)' },
    ],
  },
  {
    id: 'testing',
    title: 'Quality Testing',
    time: 'Day 1 · 07:15',
    place: 'Demo intake laboratory',
    meta: [
      { label: 'Test record', value: 'MC-QT-2026-0912' },
      { label: 'Fat / SNF', value: '3.0% / 8.5%' },
      { label: 'Adulterant screen', value: 'Within demo thresholds' },
      { label: 'Evidence', value: 'Lab report hash recorded' },
    ],
  },
  {
    id: 'processing',
    title: 'Processing Facility',
    time: 'Day 1 · 11:30',
    place: 'Registered demo processor, Bengaluru',
    meta: [
      { label: 'Production lot', value: 'MC-BLR-2026-001' },
      { label: 'Treatment', value: 'Pasteurised, homogenised' },
      { label: 'Lot size', value: '12,000 packages' },
    ],
  },
  {
    id: 'packaging',
    title: 'Packaging',
    time: 'Day 1 · 14:05',
    place: 'Line 2, demo processor',
    meta: [
      { label: 'Package ID', value: 'MC-PKG-008912' },
      { label: 'Carton', value: 'MC-CTN-000744' },
      { label: 'Best before', value: 'Day 4' },
    ],
  },
  {
    id: 'distributor',
    title: 'Distributor',
    time: 'Day 1 · 21:50',
    place: 'DIST-006, Yeshwanthpur (demo)',
    meta: [
      { label: 'Shipment', value: 'MC-SHP-003318' },
      { label: 'Cartons received', value: '60 of 60' },
      { label: 'Cold-chain log', value: '3–5 °C' },
    ],
  },
  {
    id: 'retailer',
    title: 'Retailer',
    time: 'Day 2 · 05:20',
    place: 'RTL-0231, Malleshwaram (demo)',
    meta: [
      { label: 'Retail receipt', value: 'Carton MC-CTN-000744' },
      { label: 'Recorded scans', value: '1 (this scan)' },
    ],
  },
]

export const DEMO_INVESTIGATION = {
  caseId: 'MC-INV-001',
  region: 'Bengaluru',
  distributor: 'DIST-014',
  duplicateEvents: 17,
  complaints: 9,
  outlets: 8,
  risk: 'HIGH',
  action: 'Prioritise physical inspection and sample verification.',
}

export const PURCHASE_AREAS = [
  'Malleshwaram',
  'Jayanagar',
  'Indiranagar',
  'Whitefield',
  'Electronic City',
  'Yeshwanthpur',
  'Hebbal',
  'Other (describe below)',
]
