import type { ChainRef, GeoPoint, Provenance, RiskLevel } from '../domain/types.ts'
import type { World } from '../store/world.ts'
import { assessAll, recordedRetailerFor, type PackageAssessment } from '../detection/duplicates.ts'
import { nearest, round } from '../lib/geo.ts'

/**
 * Master Investigation Agent: evidence engine.
 *
 * This module is the single source of truth for what a case contains. It reads only
 * world records (scans, complaints, shipments, lots, tests) and never the simulation's
 * ground truth. Every sentence in `reasoning` cites record IDs that exist in `evidence`.
 * A language model (Gemini) may later REWORD the narrative, but it cannot add evidence:
 * see validateCitations() and narrator.ts.
 *
 * Output is an investigation LEAD. It never declares a business guilty and never orders
 * enforcement; recommendations that change anything need human approval.
 */

export type EvidenceItem = { id: string; kind: string; description: string; provenance: Provenance; chainRef?: ChainRef | null }
export type Recommendation = { id: string; action: string; rationale: string; requiresApproval: boolean; proposalId?: string | null }
export type CaseScanEvent = { id: string; packageId: string; at: string; location: GeoPoint; onRecordedRoute: boolean }
export type CaseMovement = { shipmentId: string; fromId: string; toId: string; at: string; note?: string | null }

export type DistributorScore = { distributorId: string; share: number; anomalousRetailers: string[]; networkSize: number }

export type InvestigationCase = {
  caseId: string
  risk: Exclude<RiskLevel, 'none'>
  status: 'open' | 'under_review' | 'resolved'
  title: string
  region: string
  suspectedDistributorId: string | null
  /** Confidence in the attribution, with the numbers behind it. Not a verdict. */
  attribution: { confidence: 'strong' | 'moderate' | 'weak' | 'none'; scores: DistributorScore[] }
  batchIds: string[]
  duplicateEvents: number
  complaintCount: number
  affectedRetailerIds: string[]
  openedAt: string
  summary: string
  reasoning: string[]
  evidence: EvidenceItem[]
  recommendations: Recommendation[]
  humanReview: { status: 'awaiting_review' | 'in_review' | 'approved' | 'rejected'; reviewer: string | null; decidedAt: string | null; note: string | null }
  scanEvents: CaseScanEvent[]
  complaintIds: string[]
  movements: CaseMovement[]
  suspiciousPackageIds: string[]
  watchPackageIds: string[]
  /** Complaints reviewed but not linked, with why. Shown so noise is not silently dropped. */
  unlinkedComplaintIds: string[]
  provenance: Provenance
}

/** A retailer is "implicated" by an anomalous scan or complaint only when the point is this close. */
const RETAILER_ATTRIBUTION_KM = 2.5
const MIN_SUSPICIOUS_PACKAGES = 2

export function analyze(world: World): InvestigationCase[] {
  const assessments = assessAll(world)
  const flagged = [...assessments.values()].filter((a) => a.assessment !== 'normal')
  const suspicious = flagged.filter((a) => a.assessment === 'suspicious')
  if (suspicious.length < MIN_SUSPICIOUS_PACKAGES) return []

  const flaggedIds = new Set(flagged.map((a) => a.packageId))
  const retailers = world.retailers()

  // 1. Where did the anomalous verifications happen? (Which retailers are they next to?)
  const scanById = new Map(world.scans.map((s) => [s.id, s]))
  const anomalyByRetailer = new Map<string, string[]>()
  for (const a of flagged) {
    for (const scanId of a.anomalousScanIds) {
      const scan = scanById.get(scanId)
      if (!scan?.location) continue
      const near = nearest(scan.location, retailers, RETAILER_ATTRIBUTION_KM)
      if (!near) continue
      anomalyByRetailer.set(near.item.id, [...(anomalyByRetailer.get(near.item.id) ?? []), scanId])
    }
  }

  // 2. Which complaints connect to the pattern? Linked = flagged package, or a retailer in the anomaly set.
  const linked: string[] = []
  const unlinked: string[] = []
  for (const c of world.complaints) {
    const viaPackage = flaggedIds.has(c.packageId)
    const viaRetailer = c.matchedRetailerId !== null && anomalyByRetailer.has(c.matchedRetailerId)
    ;(viaPackage || viaRetailer ? linked : unlinked).push(c.id)
  }
  for (const c of world.complaints.filter((x) => linked.includes(x.id) && x.matchedRetailerId)) {
    const list = anomalyByRetailer.get(c.matchedRetailerId!) ?? []
    anomalyByRetailer.set(c.matchedRetailerId!, list) // ensures complaint-only retailers are counted
  }

  // 3. Which distributor's recorded network covers the anomalous retailers?
  const anomalyWeight = (rid: string) => (anomalyByRetailer.get(rid)?.length ?? 0) + world.complaints.filter((c) => linked.includes(c.id) && c.matchedRetailerId === rid).length
  const anomalous = [...anomalyByRetailer.keys()].filter((rid) => anomalyWeight(rid) > 0)
  const totalWeight = anomalous.reduce((n, r) => n + anomalyWeight(r), 0)
  const scores: DistributorScore[] = world
    .distributors()
    .map((d) => {
      const network = retailers.filter((r) => r.distributorId === d.id).map((r) => r.id)
      const hit = anomalous.filter((r) => network.includes(r))
      const weight = hit.reduce((n, r) => n + anomalyWeight(r), 0)
      return { distributorId: d.id, share: totalWeight ? round(weight / totalWeight, 3) : 0, anomalousRetailers: hit.sort(), networkSize: network.length }
    })
    .sort((a, b) => b.share - a.share || a.distributorId.localeCompare(b.distributorId))
  const top = scores[0]
  const second = scores[1]
  const confidence: InvestigationCase['attribution']['confidence'] =
    top.share >= 0.75 && (second?.share ?? 0) <= 0.25 ? 'strong' : top.share >= 0.5 ? 'moderate' : top.share > 0 ? 'weak' : 'none'
  const suspect = confidence === 'none' || confidence === 'weak' ? null : top.distributorId

  // 4. Did the flagged identities pass through the suspect's recorded custody?
  const throughSuspect = (pid: string) => {
    if (!suspect) return false
    const carton = world.packages.get(pid)!.cartonId
    return world.shipmentsForCarton(carton).some((s) => s.toId === suspect || s.fromId === suspect)
  }
  const notThroughSuspect = flagged.filter((a) => !throughSuspect(a.packageId))

  // 5. Case content.
  const lotIds = [...new Set(flagged.map((a) => world.packages.get(a.packageId)!.lotId))].sort()
  const lotBatches = lotIds.flatMap((l) => world.lots.get(l)!.inputBatchIds)
  const allTests = lotBatches.flatMap((b) => world.batches.get(b)!.testIds.map((t) => world.tests.get(t)!))
  const retailersImplicated = anomalous.sort()
  const anomalousScanIds = flagged.flatMap((a) => a.anomalousScanIds)
  const flaggedScans = world.scans.filter((s) => flaggedIds.has(s.packageId) && s.tokenValid && s.location)
  const anomalousSet = new Set(anomalousScanIds)

  // Cases are public: publish scan positions rounded to ~1 km (2 decimals), never a consumer's exact GPS fix.
  const coarse = (l: NonNullable<(typeof flaggedScans)[number]['location']>) => ({ ...l, lat: Math.round(l.lat * 100) / 100, lng: Math.round(l.lng * 100) / 100 })
  const scanEvents: CaseScanEvent[] = flaggedScans.map((s) => ({ id: s.id, packageId: s.packageId, at: s.at, location: coarse(s.location!), onRecordedRoute: !anomalousSet.has(s.id) })).sort((a, b) => a.at.localeCompare(b.at))

  const moveIds = new Set<string>()
  for (const a of flagged) for (const s of world.shipmentsForCarton(world.packages.get(a.packageId)!.cartonId)) moveIds.add(s.id)
  if (suspect) for (const s of world.shipments.values()) if (s.fromId === suspect || s.toId === suspect) moveIds.add(s.id)
  const movements: CaseMovement[] = [...moveIds]
    .map((id) => world.shipments.get(id)!)
    .sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt))
    .map((s) => ({ shipmentId: s.id, fromId: s.fromId, toId: s.toId, at: s.receivedAt ?? s.dispatchedAt, note: `${s.cartonIds.length} carton(s): ${s.cartonIds.join(', ')}` }))

  const evidence: EvidenceItem[] = []
  const ev = (id: string, kind: string, description: string) => evidence.push({ id, kind, description, provenance: 'offchain', chainRef: null })
  for (const s of anomalousScanIds.sort()) {
    const scan = scanById.get(s)!
    const pkg = world.packages.get(scan.packageId)!
    const rr = recordedRetailerFor(world, scan.packageId)
    ev(s, 'duplicate_scan', `${scan.packageId} (lot ${pkg.lotId}) verified at ${scan.location?.area ?? 'unknown location'} on ${scan.at.slice(0, 10)}; recorded retailer ${rr ?? 'none'}.`)
  }
  // Case evidence is public and is sent to the narrator model, so it never copies a consumer's free text
  // (retailer name / location as typed). It names only the retailer we matched from our own records.
  const shop = (c: (typeof world.complaints)[number]) => {
    const r = c.matchedRetailerId ? world.participants.get(c.matchedRetailerId) : undefined
    return r ? `${r.name} (${r.location.area})` : 'a retailer not matched to our records'
  }
  for (const c of world.complaints.filter((x) => linked.includes(x.id))) {
    ev(c.id, 'complaint', `${c.reference}: ${c.category.replace(/_/g, ' ')} reported for ${c.packageId} at ${shop(c)}.`)
  }
  for (const c of world.complaints.filter((x) => unlinked.includes(x.id))) {
    ev(c.id, 'complaint_not_linked', `${c.reference}: ${c.category.replace(/_/g, ' ')} at ${shop(c)}. Reviewed and NOT linked: package normal, retailer shows no anomalous activity.`)
  }
  for (const m of movements) ev(m.shipmentId, 'shipment', `${m.fromId} → ${m.toId}, ${m.note}.`)
  for (const l of lotIds) ev(l, 'lot', `Lot ${l}: ${world.lots.get(l)!.packageCount} package identities, Merkle root ${world.lots.get(l)!.merkleRoot}.`)
  for (const t of allTests) ev(t.id, 'test_evidence', `${t.lab}: ${t.parameters.every((p) => p.result === 'pass') ? 'all parameters within limits' : 'one or more parameters failed'} (evidence hash ${t.evidenceHash.slice(0, 18)}…).`)

  // 6. Narrative: every claim cites record IDs that exist above.
  const cite = (ids: string[], max = 4) => `[${ids.slice(0, max).join(', ')}${ids.length > max ? `, +${ids.length - max} more` : ''}]`
  const reasoning: string[] = []
  const dupScanIds = anomalousScanIds.slice().sort()
  reasoning.push(
    `${suspicious.length} package identities were verified by separate devices in places more than 5 km apart, which a single physical package cannot do ${cite(dupScanIds)}.` +
      (watchNote(flagged, suspicious)),
  )
  const maxSep = Math.max(0, ...suspicious.map((a) => a.maxSeparationKm ?? 0))
  reasoning.push(`The largest separation between two verifications of the same package was ${maxSep} km. Repeat visits from one device were excluded from this count.`)
  if (retailersImplicated.length) {
    const names = retailersImplicated.map((r) => `${world.participant(r).name} (${world.participant(r).location.area})`).join(', ')
    reasoning.push(`The anomalous verifications and linked complaints cluster at ${retailersImplicated.length} retailers: ${names} ${cite(dupScanIds)}.`)
  }
  if (suspect) {
    const s = scores.find((x) => x.distributorId === suspect)!
    reasoning.push(
      `${Math.round(s.share * 100)}% of the anomalous activity is at retailers in ${suspect}'s recorded network (${s.anomalousRetailers.length} of its ${s.networkSize} retailers). Attribution confidence: ${confidence}. This points an inspection at ${suspect}; it is not a finding of wrongdoing.`,
    )
    reasoning.push(
      `${notThroughSuspect.length} of ${flagged.length} flagged package identities have recorded shipments that never passed through ${suspect} ${cite(movements.map((m) => m.shipmentId))}. Their genuine units were delivered elsewhere, so product carrying these identities at ${suspect}'s retailers is not explained by recorded stock.`,
    )
  } else {
    reasoning.push('No single distributor accounts for enough of the anomalous activity to name one. More evidence is needed.')
  }
  if (linked.length) reasoning.push(`${linked.length} consumer complaints are connected by package or retailer ${cite(linked)}. They describe duplicate identities, tampering and quality concerns, which are consumer reports and not laboratory findings.`)
  if (unlinked.length) reasoning.push(`${unlinked.length} other complaint(s) were reviewed and not linked because their package is normal and their retailer shows no anomalous activity ${cite(unlinked)}.`)
  if (allTests.length)
    reasoning.push(
      `The recorded simulated test evidence for the input milk batches shows no failed parameters ${cite(allTests.map((t) => t.id))}. This is consistent with the problem entering downstream, but it does not prove the counterfeit product is safe or unsafe: no counterfeit sample has been tested.`,
    )

  const risk: InvestigationCase['risk'] = suspicious.length >= 5 && linked.length >= 2 && confidence === 'strong' ? 'high' : suspicious.length >= 3 && (linked.length >= 1 || confidence !== 'none') ? 'medium' : 'low'
  const region = retailersImplicated.length ? `${[...new Set(retailersImplicated.map((r) => world.participant(r).location.area))].slice(0, 3).join(', ')}${retailersImplicated.length > 3 ? ' and nearby' : ''}` : 'Bengaluru'
  const openedAt = [...flaggedScans.map((s) => s.at), ...world.complaints.filter((c) => linked.includes(c.id)).map((c) => c.submittedAt)].sort().at(-1)!

  const sampleRetailers = retailersImplicated.slice(0, 6)
  const recommendations: Recommendation[] = [
    {
      id: 'REC-1',
      action: `Collect physical samples from ${sampleRetailers.join(', ')} and compare packaging and QR print quality with a retained genuine pack from lot ${lotIds[0]}.`,
      rationale: 'Counterfeit status can only be confirmed by physical inspection and laboratory testing, which this system has not done.',
      requiresApproval: false,
    },
    ...(suspect
      ? [
          {
            id: 'REC-2',
            action: `Request ${suspect}'s stock and dispatch records and reconcile them against shipments ${movements.filter((m) => m.fromId === suspect || m.toId === suspect).map((m) => m.shipmentId).join(', ')}.`,
            rationale: 'The flagged identities do not appear in the distributor’s recorded custody; a stock reconciliation tests that.',
            requiresApproval: false,
          } satisfies Recommendation,
        ]
      : []),
    {
      id: 'REC-3',
      action: `Flag ${suspicious.length} duplicated package identities for re-verification and issue a consumer advisory for lots ${lotIds.join(', ')}.`,
      rationale: 'Reduces consumer risk while inspection is pending. Changes the status of identities, so a human officer must approve it.',
      requiresApproval: true,
      proposalId: null,
    },
  ]

  const title = suspect
    ? `Duplicated QR identities concentrated in ${suspect}'s retail network`
    : 'Duplicated QR identities with no single distributor attributable'

  return [
    {
      caseId: 'MC-CASE-2026-001',
      risk,
      status: 'open',
      title,
      region,
      suspectedDistributorId: suspect,
      attribution: { confidence, scores },
      batchIds: lotIds,
      duplicateEvents: anomalousScanIds.length,
      complaintCount: linked.length,
      affectedRetailerIds: retailersImplicated,
      openedAt,
      summary: `${suspicious.length} package identities from ${lotIds.length} production lot(s) were verified in several different places, with ${linked.length} linked consumer complaint(s). ${suspect ? `The pattern concentrates in ${suspect}'s retail network (${confidence} attribution).` : 'No distributor can be named yet.'} This is an investigation lead for a food-safety officer, not a finding of wrongdoing.`,
      reasoning,
      evidence,
      recommendations,
      humanReview: { status: 'awaiting_review', reviewer: null, decidedAt: null, note: null },
      scanEvents,
      complaintIds: linked,
      movements,
      suspiciousPackageIds: suspicious.map((a) => a.packageId).sort(),
      watchPackageIds: flagged.filter((a) => a.assessment === 'watch').map((a) => a.packageId).sort(),
      unlinkedComplaintIds: unlinked,
      provenance: 'offchain',
    },
  ]
}

function watchNote(flagged: PackageAssessment[], suspicious: PackageAssessment[]) {
  const watch = flagged.length - suspicious.length
  return watch ? ` ${watch} further package(s) were only seen far from their recorded retailer and are on a watch list.` : ''
}

/**
 * Guard for any narrative (deterministic or model-written): every cited ID must exist in the
 * evidence list. A model reword that cites an unknown record is rejected.
 */
const CITATION = /\b(?:SCAN-\d{6}|CMP-\d{6}|MC-SHP-\d{4}|QT-\d{3}|MC-BLR-\d{4}-\d{3})\b/g

export function validateCitations(c: Pick<InvestigationCase, 'reasoning' | 'summary' | 'evidence'>): { ok: boolean; unknown: string[] } {
  const known = new Set(c.evidence.map((e) => e.id))
  const cited = [...c.reasoning, c.summary].flatMap((t) => t.match(CITATION) ?? [])
  const unknown = [...new Set(cited.filter((id) => !known.has(id)))]
  return { ok: unknown.length === 0, unknown }
}
