import { MERKLE_SCHEME } from '../../../lib/merkle'
import { PACKAGE_ID_RE } from '../../../lib/qrPayload'
import { demoComplaintStore } from '../../db'
import type { Complaint, JourneyEvent, PageOf, Verification } from '../schemas'
import { ApiError, type MilkChainApi, type PageQuery } from '../types'
import { demoProof } from './merkleTree'
import { assessScans, type DemoScan } from './scanAnalysis'
import { byId, PARTICIPANTS, RETAILERS_BY_DISTRIBUTOR } from './participants'
import { ACTIVITY, AGENTS, BATCHES, CLONED, COMPLAINTS, GOVERNANCE, INVESTIGATIONS, LOTS, OVERVIEW, REVOKED, SHIPMENTS, TESTS } from './records'

/**
 * DEMO adapter. Serves the synthetic Bengaluru dataset from the browser.
 * It is NOT a backend: it never sends data anywhere, never touches a chain,
 * and every record it returns is marked provenance "demo".
 */

const delay = <T>(v: T, ms = 220) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms))

function page<T>(items: T[], q: PageQuery = {}): PageOf<T> {
  const pageSize = q.pageSize ?? 20
  const pageNo = Math.max(1, q.page ?? 1)
  return { items: items.slice((pageNo - 1) * pageSize, pageNo * pageSize), page: pageNo, pageSize, total: items.length }
}

const PER_CARTON = 24
/** Simulated scans recorded by the counterfeit simulation, kept in memory only. */
const simulatedScans = new Map<string, DemoScan[]>()

const pkgNum = (id: string) => Number(id.slice(7))
const pkgId = (n: number) => `MC-PKG-${String(n).padStart(6, '0')}`
const lotFor = (n: number) => LOTS.find((l) => n >= l.first && n < l.first + l.packageCount)
const addDays = (iso: string, d: number) => new Date(new Date(iso).getTime() + d * 864e5).toISOString()
const addMins = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 6e4).toISOString()

function buildVerification(packageId: string): Verification {
  const base: Verification = { packageId, status: 'unknown', statusReasons: [], product: null, lotId: null, journey: [], tests: [], provenance: 'demo' }
  if (!PACKAGE_ID_RE.test(packageId)) return { ...base, status: 'invalid', statusReasons: ['This is not a valid Milk Chain package ID.'] }
  const n = pkgNum(packageId)
  const lot = lotFor(n)
  if (!lot) return { ...base, status: 'unknown', statusReasons: ['No Milk Chain package with this identity has been issued.'] }

  const offset = n - lot.first
  const carton = Math.floor(offset / PER_CARTON) + Math.ceil(lot.first / PER_CARTON)
  const cartonId = `MC-CTN-${String(carton).padStart(6, '0')}`
  const distributorId = CLONED[packageId] ? 'DIST-009' : lot.distributors[carton % lot.distributors.length]
  const outlets = RETAILERS_BY_DISTRIBUTOR[distributorId]
  const retailerId = CLONED[packageId]?.realRetailer ?? outlets[(Math.floor(carton / 3) + 2) % outlets.length]
  const retailer = byId(retailerId)!
  const distributor = byId(distributorId)!
  const processor = byId(lot.processorId)!
  const batches = BATCHES.filter((b) => lot.inputBatchIds.includes(b.id))
  const tests = TESTS.filter((t) => lot.inputBatchIds.includes(t.batchId))
  const firstBatch = batches[0]
  const cc = byId(firstBatch.collectionCentreId)!

  const ev = (stage: JourneyEvent['stage'], pid: string, at: string, extra: Partial<JourneyEvent> = {}): JourneyEvent => {
    const p = byId(pid)!
    return { stage, participant: { id: p.id, name: p.name, role: p.role, ensName: p.ensName ?? null }, location: `${p.location.area}, Bengaluru`, timestamp: at, agent: null, batchId: null, evidence: [], provenance: 'demo', chainRef: null, ...extra }
  }

  const journey: JourneyEvent[] = [
    ev('farm', firstBatch.farmerIds[0], addMins(firstBatch.collectedAt, -55), { batchId: firstBatch.id, evidence: [{ label: 'Contributing farmers', value: `${batches.flatMap((b) => b.farmerIds).length} (synthetic)` }] }),
    ev('collection_centre', cc.id, firstBatch.collectedAt, { batchId: firstBatch.id, evidence: batches.map((b) => ({ label: b.id, value: `${b.volumeLitres.toLocaleString('en-IN')} L` })) }),
    ev('quality_testing', cc.id, tests[0]?.testedAt ?? firstBatch.collectedAt, { batchId: firstBatch.id, agent: null, evidence: tests.map((t) => ({ label: t.id, value: t.parameters.every((p) => p.result === 'pass') ? 'All recorded parameters within limits' : 'One or more parameters outside limits' })) }),
    ev('processing', processor.id, lot.producedAt, { agent: 'processor.milkchain.eth', batchId: lot.id, evidence: [{ label: 'Production lot', value: lot.id }, { label: 'Input batches', value: lot.inputBatchIds.join(', ') }] }),
    ev('packaging', processor.id, addMins(lot.producedAt, 155), { agent: 'processor.milkchain.eth', batchId: lot.id, evidence: [{ label: 'Package identity', value: packageId }, { label: 'Carton', value: cartonId }] }),
    ev('distributor', distributor.id, addMins(lot.producedAt, 620), { agent: 'distributor.milkchain.eth', batchId: lot.id, evidence: [{ label: 'Carton received', value: cartonId }] }),
    ev('retailer', retailer.id, addMins(lot.producedAt, 1070), { agent: 'retailer.milkchain.eth', batchId: lot.id, evidence: [{ label: 'Retail receipt', value: cartonId }] }),
  ]

  const proof = demoProof(lot.id, () => Array.from({ length: lot.packageCount }, (_, i) => pkgId(lot.first + i)), packageId)
  const product = { name: lot.productName, brand: 'Milk Chain demo brand', processorId: processor.id, processorName: processor.name, sizeMl: lot.sizeMl, manufacturedAt: lot.producedAt, expiresAt: addDays(lot.producedAt, lot.days) }

  const result: Verification = {
    ...base,
    status: 'verified',
    statusReasons: ['Identity was issued for this lot and its recorded route is consistent.'],
    product,
    lotId: lot.id,
    cartonId,
    retailer: { id: retailer.id, name: retailer.name, area: retailer.location.area },
    journey,
    tests,
    proof: proof ? { scheme: MERKLE_SCHEME, ...proof } : null,
    batchCommitment: null,
    duplicateAssessment: { scanCount: 1, distinctLocations: 1, assessment: 'normal', explanation: 'No other scans of this identity are recorded.' },
  }

  if (REVOKED[packageId]) return { ...result, status: 'revoked', statusReasons: [REVOKED[packageId]] }
  if (CLONED[packageId]) {
    const scans = INVESTIGATIONS[0].scanEvents.filter((s) => s.packageId === packageId)
    return {
      ...result,
      status: 'suspicious',
      statusReasons: [
        `This identity has been scanned ${scans.length + 1} times, at outlets in ${new Set(scans.map((s) => s.location.area)).size} areas that never received it.`,
        'It is part of open investigation MC-INV-001. The pack in your hand may carry a copied code.',
      ],
      duplicateAssessment: { scanCount: scans.length + 1, distinctLocations: new Set(scans.map((s) => s.location.area)).size + 1, assessment: 'suspicious', explanation: 'Scanned at several outlets outside the recorded route within hours.' },
    }
  }
  return result
}

export const demoApi: MilkChainApi = {
  kind: 'demo',

  verifyPackage: async (id) => delay(buildVerification(id), 450),

  async submitComplaint(input) {
    const n = 7000 + Math.floor(Math.random() * 2000)
    const now = new Date().toISOString()
    const c: Complaint = {
      id: `DEMO-CMP-${n}`,
      reference: `DEMO-RPT-${n}`,
      packageId: input.packageId,
      batchId: input.batchId,
      productName: null,
      category: input.category,
      submittedAt: now,
      status: 'received',
      investigationStatus: 'queued',
      caseId: null,
      updates: [
        { at: now, message: 'Demo report stored in this browser only. Nothing was sent to a server or to any authority.' },
        { at: now, message: 'In live mode the report is sent to the Milk Chain backend and queued for the Master Investigation Agent.' },
      ],
      provenance: 'demo',
    }
    await demoComplaintStore.put(c)
    return delay(c, 600)
  },

  async getComplaint(id) {
    const local = await demoComplaintStore.get(id)
    const c = local ?? COMPLAINTS.find((x) => x.id === id || x.reference === id)
    if (!c) throw new ApiError('not_found', 'Report not found.')
    return delay(c)
  },
  listComplaints: async (q) => delay(page(COMPLAINTS.filter((c) => !q.caseId || c.caseId === q.caseId), q)),

  getMe: async (address) => delay({ address, participantId: null, roles: [], displayName: null }),

  listParticipants: async (q) => delay(page(PARTICIPANTS.filter((p) => (!q.role || p.role === q.role) && (!q.risk || p.risk === q.risk) && (!q.area || p.location.area === q.area)), { pageSize: 100, ...q })),
  async getParticipant(id) {
    const p = byId(id)
    if (!p) throw new ApiError('not_found', 'Participant not found.')
    return delay(p)
  },

  listBatches: async (q) => delay(page(BATCHES.filter((b) => (!q.collectionCentreId || b.collectionCentreId === q.collectionCentreId) && (!q.farmerId || b.farmerIds.includes(q.farmerId))), q)),
  listQualityTests: async (q) => delay(page(TESTS.filter((t) => !q.batchId || t.batchId === q.batchId), q)),
  listLots: async (q) => delay(page(LOTS.filter((l) => !q.processorId || l.processorId === q.processorId).map(stripLot), q)),
  async getLot(id) {
    const l = LOTS.find((x) => x.id === id)
    if (!l) throw new ApiError('not_found', 'Lot not found.')
    return delay(stripLot(l))
  },
  listShipments: async (q) => delay(page(SHIPMENTS.filter((s) => (!q.participantId || s.fromId === q.participantId || s.toId === q.participantId) && (!q.status || s.status === q.status)), q)),

  async listLotCartons(lotId, q) {
    const lot = LOTS.find((l) => l.id === lotId)
    if (!lot) throw new ApiError('not_found', 'Lot not found.')
    const firstCarton = Math.ceil(lot.first / PER_CARTON)
    const cartons = Math.ceil(lot.packageCount / PER_CARTON)
    const pageSize = q.pageSize ?? 3
    let start = ((q.page ?? 1) - 1) * pageSize
    if (q.aroundPackageId && PACKAGE_ID_RE.test(q.aroundPackageId)) {
      const off = pkgNum(q.aroundPackageId) - lot.first
      if (off >= 0 && off < lot.packageCount) start = Math.floor(off / PER_CARTON)
    }
    const items = Array.from({ length: Math.max(0, Math.min(pageSize, cartons - start)) }, (_, i) => {
      const idx = start + i
      const cartonId = `MC-CTN-${String(firstCarton + idx).padStart(6, '0')}`
      const from = lot.first + idx * PER_CARTON
      const to = Math.min(lot.first + lot.packageCount, from + PER_CARTON)
      return {
        cartonId,
        lotId,
        packageIds: Array.from({ length: to - from }, (_, k) => pkgId(from + k)),
        shipmentId: SHIPMENTS.find((s) => s.cartonIds.includes(cartonId))?.id ?? null,
        provenance: 'demo' as const,
      }
    })
    return delay({ items, page: Math.floor(start / pageSize) + 1, pageSize, total: cartons })
  },

  async recordScan(packageId, scan) {
    const list = simulatedScans.get(packageId) ?? []
    const s: DemoScan = { id: `SIM-SCN-${list.length + 1}`, packageId, deviceId: scan.deviceId, location: scan.location, at: scan.at, onRecordedRoute: false }
    const next = [...list, s]
    simulatedScans.set(packageId, next)
    return delay(assessScans(packageId, next), 500)
  },

  // Demo mode has no server, so a consumer scan is never recorded anywhere. Say so instead of
  // pretending it counted.
  async submitScan(packageId) {
    return delay(
      {
        scanId: 'DEMO-NOT-RECORDED',
        recordedAt: new Date().toISOString(),
        counted: false,
        notCountedReason: 'Demo mode: nothing is sent to a server, so this scan is not recorded or counted.',
        verification: buildVerification(packageId),
      },
      300,
    )
  },

  async resetDemo() {
    simulatedScans.clear()
  },

  getOverview: async () => delay(OVERVIEW),
  listInvestigations: async (q) => delay(page(INVESTIGATIONS.filter((i) => (!q.risk || i.risk === q.risk) && (!q.status || i.status === q.status)), q)),
  async getInvestigation(caseId) {
    const i = INVESTIGATIONS.find((x) => x.caseId === caseId)
    if (!i) throw new ApiError('not_found', 'Investigation not found.')
    return delay(i)
  },

  listAgents: async () => delay(AGENTS),
  getGovernance: async () => delay(GOVERNANCE),
  listActivity: async (q) => delay(page([...ACTIVITY].sort((a, b) => b.at.localeCompare(a.at)).filter((a) => (!q.type || a.type === q.type) && (!q.provenance || a.provenance === q.provenance)), q)),
}

function stripLot(l: (typeof LOTS)[number]) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { first, sizeMl, distributors, days, ...lot } = l
  return lot
}
