import type { Config } from '../config.ts'
import type { Carton, MilkBatch, PackageIdentity, Participant, ProductionLot, QualityTest, Shipment, TestParameter } from '../domain/types.ts'
import { World } from '../store/world.ts'
import { PARTICIPANTS, PROCESSOR_ID } from './participants.ts'
import { makeRng, type Rng } from '../lib/rng.ts'
import { buildLotTree } from '../package-identity/merkle.ts'
import { deriveToken, sha256Hex } from '../package-identity/tokens.ts'
import { recordScan } from '../package-identity/scans.ts'
import { submitComplaint } from '../complaints/service.ts'

/**
 * Deterministic Bengaluru scenario. Same code + same QR_TOKEN_SECRET => byte-identical world.
 * No Math.random, no Date.now: every timestamp derives from SCENARIO_EPOCH (2026-11-18T00:00Z).
 *
 * Everything is SYNTHETIC. The "laboratory" is a simulated rule set, not a real lab, and
 * its results are labelled as such wherever they are shown.
 */
export const SCENARIO_SEED = 20261118
const EPOCH = Date.UTC(2026, 10, 18)
const at = (day: number, hour: number, min = 0) => new Date(EPOCH + ((day * 24 + hour) * 60 + min) * 60_000)

const PACKAGES_PER_CARTON = 24
const LAB = 'Simulated Demo Laboratory (synthetic, not a real lab)'

/**
 * What the simulation planted. Used ONLY by tests to check the investigator found the right
 * thing. The investigator never reads this; it works from world records alone.
 */
export type GroundTruth = {
  maliciousDistributorId: string
  copiedPackageIds: string[]
  /** Copied packages that were only ever scanned at the counterfeit site. */
  unconfirmedCopiedPackageIds: string[]
  counterfeitRetailerIds: string[]
  affectedLotIds: string[]
  repeatVisitPackageId: string
  familyScanPackageId: string
}

const pkgId = (n: number) => `MC-PKG-${String(n).padStart(6, '0')}`

function labParameters(failing: boolean): TestParameter[] {
  const p = (name: string, value: string, limit: string | undefined, result: TestParameter['result'] = 'pass'): TestParameter => ({ name, value, limit, result })
  return [
    p('Fat', '3.6 %', '≥ 3.0 %'),
    p('Solids-not-fat (SNF)', '8.6 %', '≥ 8.5 %'),
    p('Added water (freezing point)', '-0.532 °C', '≤ -0.512 °C'),
    p('Urea', failing ? '0.09 g/L (detected)' : 'Not detected', 'Not detected', failing ? 'fail' : 'pass'),
    p('Starch', 'Not detected', 'Not detected'),
    p('Detergent', 'Not detected', 'Not detected'),
    p('Neutralisers', 'Not detected', 'Not detected'),
  ]
}

export function buildWorld(config: Config): { world: World; truth: GroundTruth } {
  const world = new World(config)
  const rng = makeRng(SCENARIO_SEED)
  PARTICIPANTS.forEach((p) => world.participants.set(p.id, structuredClone(p) as Participant))

  buildMilkIntake(world)
  buildProduction(world)
  buildDistribution(world)
  buildGenuineScans(world, rng)
  const truth = buildCounterfeitInfiltration(world, rng)
  buildComplaints(world)

  world.activity.sort((a, b) => a.at.localeCompare(b.at))
  return { world, truth }
}

/* -------------------------------------------------------------------------- */
/* Steps 1-5: farmers, collection centres, processor, lab evidence, approval   */
/* -------------------------------------------------------------------------- */

function buildMilkIntake(world: World) {
  const defs: { id: string; farmers: string[]; cc: string; litres: number; failing: boolean }[] = [
    { id: 'MB-BLR-2026-001', farmers: ['FARM-001', 'FARM-002', 'FARM-003'], cc: 'CC-01', litres: 5200, failing: false },
    { id: 'MB-BLR-2026-002', farmers: ['FARM-004', 'FARM-005'], cc: 'CC-02', litres: 4800, failing: false },
    // A batch that fails the simulated adulterant screen: the processor must reject it.
    { id: 'MB-BLR-2026-003', farmers: ['FARM-005', 'FARM-006'], cc: 'CC-02', litres: 1800, failing: true },
  ]

  defs.forEach((d, i) => {
    const collectedAt = at(0, 4 + i)
    d.farmers.forEach((f) => world.act(f, 'supply_milk', () => undefined))
    world.act(d.cc, 'aggregate_batch', () => undefined)

    const testBody = { batchId: d.id, lab: LAB, parameters: labParameters(d.failing) }
    const test: QualityTest = {
      id: `QT-${d.id.slice(-3)}`,
      batchId: d.id,
      lab: LAB,
      testedAt: at(0, 8 + i).toISOString(),
      parameters: testBody.parameters,
      evidenceUri: null,
      evidenceHash: `0x${sha256Hex(JSON.stringify(testBody))}`,
      simulated: true,
      provenance: 'offchain',
    }
    world.act(d.cc, 'attach_test_evidence', () => world.tests.set(test.id, test))

    const batch: MilkBatch = {
      id: d.id,
      farmerIds: d.farmers,
      collectionCentreId: d.cc,
      volumeLitres: d.litres,
      collectedAt: collectedAt.toISOString(),
      testIds: [test.id],
      status: 'tested',
      decision: null,
      provenance: 'offchain',
    }
    world.batches.set(batch.id, batch)
    world.log({ type: 'supply_chain_event', title: `${d.litres} L collected at ${d.cc}`, at: collectedAt.toISOString(), actor: d.cc, ensName: null, details: { batchId: d.id } })
    world.log({ type: 'supply_chain_event', title: `Simulated lab evidence attached to ${d.id}`, at: test.testedAt, actor: d.cc, ensName: null, details: { batchId: d.id, testId: test.id, evidenceHash: test.evidenceHash } })
  })

  // Processor decision is derived from the recorded evidence, never invented.
  for (const batch of world.batches.values()) {
    const failed = batch.testIds.flatMap((t) => world.tests.get(t)!.parameters.filter((p) => p.result === 'fail').map((p) => `${p.name}: ${p.value}`))
    const decidedAt = at(0, 11)
    if (failed.length) {
      world.act(PROCESSOR_ID, 'reject_batch', () => undefined)
      batch.status = 'rejected'
      batch.decision = { by: PROCESSOR_ID, at: decidedAt.toISOString(), reason: `Rejected on simulated test evidence: ${failed.join('; ')}` }
    } else {
      world.act(PROCESSOR_ID, 'accept_batch', () => undefined)
      batch.status = 'accepted'
      batch.decision = { by: PROCESSOR_ID, at: decidedAt.toISOString(), reason: 'All simulated test parameters within limits.' }
    }
    world.log({ type: 'supply_chain_event', title: `Processor ${batch.status} ${batch.id}`, at: decidedAt.toISOString(), actor: PROCESSOR_ID, ensName: world.participant(PROCESSOR_ID).ensName, details: { batchId: batch.id, reason: batch.decision.reason } })
  }
}

/* -------------------------------------------------------------------------- */
/* Steps 5-7: approved lots, package identities, cartons                       */
/* -------------------------------------------------------------------------- */

function buildProduction(world: World) {
  const lots: { id: string; batch: string; product: string; packages: number; day: number; hour: number }[] = [
    { id: 'MC-BLR-2026-001', batch: 'MB-BLR-2026-001', product: 'Demo UHT Toned Milk 500 ml', packages: 240, day: 1, hour: 5 },
    { id: 'MC-BLR-2026-002', batch: 'MB-BLR-2026-002', product: 'Demo UHT Full Cream Milk 500 ml', packages: 120, day: 1, hour: 9 },
  ]
  let nextPkg = 1
  let nextCarton = 1

  for (const def of lots) {
    const input = world.batches.get(def.batch)!
    if (input.status !== 'accepted') throw new Error(`Lot ${def.id} would use unaccepted batch ${def.batch}`)
    const producedAt = at(def.day, def.hour)
    const lot: ProductionLot = {
      id: def.id,
      processorId: PROCESSOR_ID,
      inputBatchIds: [def.batch],
      productName: def.product,
      brand: 'Demo Dairy',
      sizeMl: 500,
      packageCount: def.packages,
      cartonCount: def.packages / PACKAGES_PER_CARTON,
      producedAt: producedAt.toISOString(),
      expiresAt: new Date(producedAt.getTime() + 90 * 86_400_000).toISOString(),
      merkleRoot: null,
      commitment: null,
      provenance: 'offchain',
    }
    world.act(PROCESSOR_ID, 'register_lot', () => world.lots.set(lot.id, lot))

    const ids: string[] = []
    world.act(PROCESSOR_ID, 'issue_identities', () => {
      for (let c = 0; c < lot.cartonCount; c++) {
        const cartonId = `MC-CTN-${String(nextCarton++).padStart(4, '0')}`
        const carton: Carton = { id: cartonId, lotId: lot.id, packageIds: [], custodianId: PROCESSOR_ID }
        for (let k = 0; k < PACKAGES_PER_CARTON; k++) {
          const id = pkgId(nextPkg++)
          const identity: PackageIdentity = { id, lotId: lot.id, cartonId, status: 'issued', issuedAt: producedAt.toISOString(), revokedAt: null, revokedReason: null }
          world.packages.set(id, identity)
          carton.packageIds.push(id)
          ids.push(id)
        }
        world.cartons.set(cartonId, carton)
      }
    })

    const tree = buildLotTree(lot.id, ids)
    world.trees.set(lot.id, tree)
    lot.merkleRoot = tree.root
    world.log({
      type: 'production_event',
      title: `Lot ${lot.id} approved: ${lot.packageCount} package identities in ${lot.cartonCount} cartons`,
      at: producedAt.toISOString(),
      actor: PROCESSOR_ID,
      ensName: world.participant(PROCESSOR_ID).ensName,
      details: { lotId: lot.id, inputBatch: def.batch, merkleRoot: tree.root },
    })
  }
}

/* -------------------------------------------------------------------------- */
/* Steps 8-9: distributors and retailers receive stock                         */
/* -------------------------------------------------------------------------- */

let shipmentCounter = 0

function ship(world: World, fromId: string, toId: string, cartonNumbers: number[], dispatchAt: Date, receiveAt: Date) {
  const cartonIds = cartonNumbers.map((n) => `MC-CTN-${String(n).padStart(4, '0')}`)
  const shipment: Shipment = {
    id: `MC-SHP-${String(++shipmentCounter).padStart(4, '0')}`,
    fromId,
    toId,
    cartonIds,
    dispatchedAt: dispatchAt.toISOString(),
    receivedAt: null,
    status: 'in_transit',
    provenance: 'offchain',
  }
  world.act(fromId, 'dispatch_shipment', () => world.shipments.set(shipment.id, shipment))
  for (const cid of cartonIds) {
    const carton = world.cartons.get(cid)
    if (!carton) throw new Error(`Unknown carton ${cid}`)
    // A participant can only ship cartons it holds.
    if (carton.custodianId !== fromId) throw new Error(`${fromId} does not hold ${cid} (held by ${carton.custodianId})`)
    if (fromId === PROCESSOR_ID) for (const pid of carton.packageIds) world.packages.get(pid)!.status = 'active'
  }
  world.act(toId, 'receive_shipment', () => {
    shipment.receivedAt = receiveAt.toISOString()
    shipment.status = 'received'
    for (const cid of cartonIds) world.cartons.get(cid)!.custodianId = toId
  })
  const sender = world.participant(fromId)
  world.log({
    type: 'supply_chain_event',
    title: `${shipment.id}: ${cartonIds.length} cartons ${fromId} → ${toId}`,
    at: receiveAt.toISOString(),
    actor: fromId,
    ensName: sender.ensName,
    details: { shipmentId: shipment.id, cartons: String(cartonIds.length) },
  })
}

function buildDistribution(world: World) {
  shipmentCounter = 0
  // Processor → distributors (Nov 20)
  ship(world, PROCESSOR_ID, 'DIST-006', [1, 2, 3, 4, 11, 12], at(2, 4), at(2, 9, 30))
  ship(world, PROCESSOR_ID, 'DIST-009', [5, 6, 7, 8, 13, 14], at(2, 4, 30), at(2, 10))
  ship(world, PROCESSOR_ID, 'DIST-014', [9, 10, 15], at(2, 5), at(2, 11))
  // Distributors → retailers (Nov 21)
  ship(world, 'DIST-006', 'RTL-0231', [1, 2], at(3, 4), at(3, 6))
  ship(world, 'DIST-006', 'RTL-0232', [3, 11], at(3, 4, 30), at(3, 6, 30))
  ship(world, 'DIST-006', 'RTL-0233', [4, 12], at(3, 5), at(3, 7))
  ship(world, 'DIST-009', 'RTL-0310', [5, 13], at(3, 4), at(3, 6))
  ship(world, 'DIST-009', 'RTL-0311', [6, 7], at(3, 4, 30), at(3, 6, 30))
  ship(world, 'DIST-009', 'RTL-0312', [8, 14], at(3, 5), at(3, 7))
  ship(world, 'DIST-014', 'RTL-0520', [9, 15], at(3, 5), at(3, 7))
  ship(world, 'DIST-014', 'RTL-0521', [10], at(3, 5, 30), at(3, 7, 30))
}

/* -------------------------------------------------------------------------- */
/* Step 11: honest consumers scan genuine packages                             */
/* -------------------------------------------------------------------------- */

/** Packages the malicious distributor copies (QR identities lifted from genuine stock). */
const COPIED = [3, 7, 11, 15, 19, 51, 55, 59, 63, 125, 131, 137, 243, 249, 255]
/** Copies whose genuine original was never scanned: only the counterfeit site ever scanned them. */
const UNCONFIRMED = [28, 70, 40]
const COUNTERFEIT_RETAILERS = ['RTL-0522', 'RTL-0523', 'RTL-0524', 'RTL-0525', 'RTL-0520']
const REPEAT_VISIT_PKG = 10
const FAMILY_SCAN_PKG = 13

function recordedRetailer(world: World, packageId: string): Participant {
  const carton = world.cartons.get(world.packages.get(packageId)!.cartonId)!
  return world.participant(carton.custodianId)
}

function jitter(rng: Rng, p: { lat: number; lng: number }, km: number) {
  const dLat = km / 111
  const dLng = km / (111 * Math.cos((p.lat * Math.PI) / 180))
  return { lat: +(p.lat + rng.between(-dLat, dLat)).toFixed(5), lng: +(p.lng + rng.between(-dLng, dLng)).toFixed(5) }
}

function scanWithToken(world: World, rng: Rng, packageId: string, session: string, when: Date, around: { lat: number; lng: number }, radiusKm: number, source: 'consumer' | 'retailer' = 'consumer') {
  const loc = radiusKm === 0 ? { ...around } : jitter(rng, around, radiusKm)
  return recordScan(world, { packageId, sessionId: session, token: deriveToken(world.config.QR_TOKEN_SECRET, packageId), location: { ...loc, accuracyM: 30 }, source, at: when })
}

function buildGenuineScans(world: World, rng: Rng) {
  // Skip packages that have their own hand-written scan stories below.
  const copied = new Set([...COPIED, ...UNCONFIRMED, REPEAT_VISIT_PKG, FAMILY_SCAN_PKG].map(pkgId))
  let s = 0
  for (const carton of world.cartons.values()) {
    const retailer = world.participant(carton.custodianId)
    if (retailer.role !== 'retailer') continue
    carton.packageIds.forEach((id, idx) => {
      if (copied.has(id)) return
      if (idx % 6 === 0) scanWithToken(world, rng, id, `genuine-consumer-${id}`, at(4 + (s++ % 5), 7 + (s % 10), (s * 7) % 60), retailer.location, 1.0)
      if (idx % 12 === 0) scanWithToken(world, rng, id, `genuine-retailer-${retailer.id}`, at(3, 8, idx), retailer.location, 0, 'retailer')
    })
  }

  // A consumer reopening the same page several times is ONE physical verification.
  const repeat = pkgId(REPEAT_VISIT_PKG)
  const home = recordedRetailer(world, repeat).location
  for (let k = 0; k < 4; k++) scanWithToken(world, rng, repeat, 'genuine-repeat-visitor', at(5, 9 + k * 6), { lat: home.lat + 0.003, lng: home.lng + 0.002 }, 0)

  // Two family members at the same home: two sessions, same place. Still normal.
  const family = pkgId(FAMILY_SCAN_PKG)
  const fhome = recordedRetailer(world, family).location
  scanWithToken(world, rng, family, 'family-member-a', at(5, 18), { lat: fhome.lat + 0.004, lng: fhome.lng - 0.003 }, 0)
  scanWithToken(world, rng, family, 'family-member-b', at(5, 19), { lat: fhome.lat + 0.0042, lng: fhome.lng - 0.0031 }, 0)
}

/* -------------------------------------------------------------------------- */
/* Step 10: malicious distributor copies genuine QR identities                 */
/* -------------------------------------------------------------------------- */

function buildCounterfeitInfiltration(world: World, rng: Rng): GroundTruth {
  const malicious = 'DIST-014'
  const sites = COUNTERFEIT_RETAILERS.map((id) => world.participant(id))

  COPIED.forEach((n, i) => {
    const id = pkgId(n)
    const genuine = recordedRetailer(world, id)
    // The real package is bought and scanned near its recorded retailer first.
    scanWithToken(world, rng, id, `genuine-consumer-${id}`, at(5 + (i % 3), 10 + (i % 6), i * 3), genuine.location, 1.0)
    // Then fakes carrying the same QR are sold at the counterfeit sites, days later.
    const site = sites[i % sites.length]
    scanWithToken(world, rng, id, `counterfeit-buyer-${id}-1`, at(9 + (i % 6), 8 + (i % 9), i * 4), site.location, 0.8)
    // The same QR was printed on several fakes: some are scanned by a second buyer elsewhere.
    if (i % 3 === 0) scanWithToken(world, rng, id, `counterfeit-buyer-${id}-2`, at(11 + (i % 4), 15, i), sites[(i + 1) % sites.length].location, 0.8)
  })

  UNCONFIRMED.forEach((n, i) => {
    const id = pkgId(n)
    scanWithToken(world, rng, id, `counterfeit-buyer-${id}-1`, at(12 + i, 11), sites[(i + 1) % sites.length].location, 0.6)
  })

  return {
    maliciousDistributorId: malicious,
    copiedPackageIds: COPIED.map(pkgId),
    unconfirmedCopiedPackageIds: UNCONFIRMED.map(pkgId),
    counterfeitRetailerIds: COUNTERFEIT_RETAILERS,
    affectedLotIds: ['MC-BLR-2026-001', 'MC-BLR-2026-002'],
    repeatVisitPackageId: pkgId(REPEAT_VISIT_PKG),
    familyScanPackageId: pkgId(FAMILY_SCAN_PKG),
  }
}

/* -------------------------------------------------------------------------- */
/* Step 13: consumers complain                                                 */
/* -------------------------------------------------------------------------- */

function buildComplaints(world: World) {
  const c = (
    n: number,
    packageNumber: number,
    category: 'duplicate_qr' | 'packaging_tampering' | 'suspicious_quality' | 'product_mismatch' | 'other',
    retailerId: string,
    day: number,
    description: string,
  ) => {
    const r = world.participant(retailerId)
    submitComplaint(
      world,
      {
        packageId: pkgId(packageNumber),
        batchId: null,
        category,
        retailerName: r.name,
        purchaseLocation: `${r.location.area}, Bengaluru`,
        purchaseDate: at(day, 0).toISOString().slice(0, 10),
        description,
        approximateLocation: { lat: r.location.lat, lng: r.location.lng, accuracyM: 60 },
        clientDraftId: `seed-draft-${n}`,
      },
      [],
      at(day, 12 + n),
    )
  }

  c(1, 3, 'duplicate_qr', 'RTL-0522', 10, 'The page said this package was already verified in another part of the city, but I bought it here today.')
  c(2, 11, 'packaging_tampering', 'RTL-0523', 11, 'The carton seal looked reprinted and the QR sticker was slightly raised, like it had been stuck on.')
  c(3, 55, 'suspicious_quality', 'RTL-0524', 12, 'The milk smelled off and was thinner than usual. The QR showed a different shop than where I bought it.')
  c(4, 125, 'duplicate_qr', 'RTL-0525', 13, 'My friend scanned a pack from the same lot and got the same QR identity in a different locality.')
  c(5, 249, 'product_mismatch', 'RTL-0522', 14, 'The product on the QR page is full cream milk but the pack I received looks like a different, unbranded carton.')
  // Unrelated, low-signal complaint on a genuine package: must NOT be attributed to the infiltration.
  c(6, 80, 'other', 'RTL-0233', 12, 'The carton was dented on one corner when I bought it. The milk itself seemed fine.')
}
