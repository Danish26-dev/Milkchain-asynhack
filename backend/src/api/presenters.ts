import type { AppState } from '../state.ts'
import type { World } from '../store/world.ts'
import type { ComplaintRecord, Participant, QualityTest, RiskLevel } from '../domain/types.ts'
import { assessAll, assessPackage } from '../detection/duplicates.ts'
import { MERKLE_SCHEME, proofFor } from '../package-identity/merkle.ts'
import { tokenMatches } from '../package-identity/tokens.ts'
import type { InvestigationCase } from '../investigation/analyzer.ts'
import type { Narrative } from '../investigation/narrator.ts'

/**
 * Maps domain records to the response shapes in the frontend contract
 * (src/services/api/schemas.ts). If a shape changes there, change it here and in docs/API.md.
 */
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number }

export function paginate<T>(all: T[], page: number, pageSize: number): Page<T> {
  const start = (page - 1) * pageSize
  return { items: all.slice(start, start + pageSize), page, pageSize, total: all.length }
}

/* ------------------------------ participants ------------------------------ */

export function riskByParticipant(state: AppState): Map<string, { risk: RiskLevel; signals: string[] }> {
  const out = new Map<string, { risk: RiskLevel; signals: string[] }>()
  for (const c of state.cases.values()) {
    if (c.suspectedDistributorId) {
      out.set(c.suspectedDistributorId, { risk: c.risk, signals: [`${c.duplicateEvents} anomalous verification events across ${c.affectedRetailerIds.length} linked retailers (${c.caseId})`] })
    }
    for (const r of c.affectedRetailerIds) {
      const n = c.scanEvents.filter((s) => !s.onRecordedRoute && state.world.participant(r).location.area === s.location.area).length
      out.set(r, { risk: n >= 3 ? 'high' : 'medium', signals: [`${n} anomalous verification event(s) near this retailer (${c.caseId})`] })
    }
  }
  return out
}

export function presentParticipant(state: AppState, p: Participant, risks = riskByParticipant(state)) {
  const w = state.world
  const held = [...w.cartons.values()].filter((c) => c.custodianId === p.id)
  const lots = new Set<string>()
  if (p.role === 'processor') w.lots.forEach((l) => lots.add(l.id))
  if (p.role === 'distributor' || p.role === 'retailer') for (const c of held) lots.add(c.lotId)
  if (p.role === 'collection_centre') for (const b of w.batches.values()) if (b.collectionCentreId === p.id) lots.add(b.id)
  if (p.role === 'farmer') for (const b of w.batches.values()) if (b.farmerIds.includes(p.id)) lots.add(b.id)
  const risk = risks.get(p.id)
  const holdsStock = p.role === 'distributor' || p.role === 'retailer' || p.role === 'processor'
  return {
    id: p.id,
    role: p.role,
    name: p.name,
    ensName: p.ensName,
    walletAddress: p.walletAddress,
    location: p.location,
    simulated: true as const,
    risk: risk?.risk ?? ('none' as RiskLevel),
    riskSignals: risk?.signals ?? [],
    inventory: holdsStock ? { cartons: held.length, packages: held.reduce((n, c) => n + c.packageIds.length, 0) } : null,
    relatedBatchIds: [...lots].sort(),
  }
}

/* -------------------------------- records --------------------------------- */

export const presentTest = (t: QualityTest) => ({
  id: t.id,
  batchId: t.batchId,
  lab: t.lab,
  testedAt: t.testedAt,
  parameters: t.parameters,
  evidenceUri: t.evidenceUri,
  evidenceHash: t.evidenceHash,
  provenance: t.provenance,
})

export function presentLot(w: World, id: string) {
  const l = w.lots.get(id)!
  const pkgs = [...w.packages.values()].filter((p) => p.lotId === id)
  const shipped = pkgs.filter((p) => w.cartons.get(p.cartonId)!.custodianId !== l.processorId).length
  return {
    id: l.id,
    processorId: l.processorId,
    inputBatchIds: l.inputBatchIds,
    productName: l.productName,
    packageCount: l.packageCount,
    cartonCount: l.cartonCount,
    producedAt: l.producedAt,
    merkleRoot: l.merkleRoot,
    commitment: l.commitment,
    reconciliation: { expectedPackages: l.packageCount, identitiesIssued: pkgs.length, shipped },
    provenance: l.provenance,
  }
}

export function presentComplaint(c: ComplaintRecord, w: World) {
  const pkg = w.packages.get(c.packageId)
  const lot = pkg ? w.lots.get(pkg.lotId) : undefined
  return {
    id: c.id,
    reference: c.reference,
    packageId: c.packageId,
    batchId: c.batchId,
    productName: lot?.productName ?? null,
    category: c.category,
    submittedAt: c.submittedAt,
    status: c.status,
    investigationStatus: c.status === 'resolved' || c.status === 'closed' ? ('closed' as const) : c.caseId ? ('open' as const) : c.status === 'received' ? ('queued' as const) : ('none' as const),
    caseId: c.caseId,
    updates: c.updates,
    provenance: c.provenance,
  }
}

/* ------------------------------ verification ------------------------------ */

export function presentVerification(state: AppState, packageId: string, token: string | null) {
  const w = state.world
  const unknown = { packageId, status: 'unknown' as const, statusReasons: ['No package with this identity exists in Milk Chain.'], product: null, lotId: null, cartonId: null, retailer: null, journey: [], tests: [], proof: null, batchCommitment: null, duplicateAssessment: null, provenance: 'offchain' as const }
  const pkg = w.packages.get(packageId)
  if (!pkg) return unknown
  const lot = w.lots.get(pkg.lotId)!
  const carton = w.cartons.get(pkg.cartonId)!
  const reasons: string[] = []
  let status: 'verified' | 'suspicious' | 'invalid' | 'revoked' | 'unknown' = 'verified'

  const a = assessPackage(w, packageId)
  if (pkg.status === 'revoked') {
    status = 'revoked'
    reasons.push(pkg.revokedReason ?? 'This package identity has been revoked.')
  } else if (token && !tokenMatches(w.config.QR_TOKEN_SECRET, packageId, token)) {
    status = 'invalid'
    reasons.push('The QR token does not match this package. The code may be damaged or forged.')
  } else if (pkg.status === 'issued') {
    status = 'unknown'
    reasons.push('This package identity has been issued but not yet activated for sale.')
  } else if (a.assessment === 'suspicious') {
    status = 'suspicious'
    reasons.push(a.consumerExplanation, ...a.reasons)
  } else if (a.assessment === 'watch') {
    reasons.push(a.consumerExplanation)
  } else {
    reasons.push('This package identity was issued by the registered processor and its recorded journey is consistent.')
  }
  if (!token && status === 'verified') reasons.push('Opened without a QR token (entered by hand), so possession of the physical pack is not confirmed.')

  const retailer = a.recordedRetailerId ? w.participant(a.recordedRetailerId) : null
  const tree = w.trees.get(lot.id)
  const proof = tree ? proofFor(tree, packageId) : null
  const processor = w.participant(lot.processorId)
  const tests = lot.inputBatchIds.flatMap((b) => w.batches.get(b)!.testIds.map((t) => presentTest(w.tests.get(t)!)))

  const journey = buildJourney(w, packageId)
  return {
    packageId,
    status,
    statusReasons: reasons,
    product: { name: lot.productName, brand: lot.brand, processorId: processor.id, processorName: processor.name, sizeMl: lot.sizeMl, manufacturedAt: lot.producedAt, expiresAt: lot.expiresAt },
    lotId: lot.id,
    cartonId: carton.id,
    retailer: retailer ? { id: retailer.id, name: retailer.name, area: retailer.location.area } : null,
    journey,
    tests,
    proof: proof ? { scheme: MERKLE_SCHEME, leaf: proof.leaf, proof: proof.proof, root: proof.root } : null,
    batchCommitment: lot.commitment && lot.merkleRoot ? { root: lot.merkleRoot, chainRef: lot.commitment } : null,
    duplicateAssessment: { scanCount: a.physicalVerifications, distinctLocations: a.distinctLocations, assessment: a.assessment, explanation: a.consumerExplanation },
    provenance: 'offchain' as const,
  }
}

function buildJourney(w: World, packageId: string) {
  const pkg = w.packages.get(packageId)!
  const lot = w.lots.get(pkg.lotId)!
  const ev = (stage: string, p: Participant, ts: string, batchId: string | null, evidence: { label: string; value: string }[] = []) => ({
    stage,
    participant: { id: p.id, name: p.name, role: p.role, ensName: p.ensName },
    location: p.location.area,
    timestamp: ts,
    agent: null,
    batchId,
    evidence,
    provenance: 'offchain' as const,
    chainRef: null,
  })
  const out: ReturnType<typeof ev>[] = []
  for (const bid of lot.inputBatchIds) {
    const b = w.batches.get(bid)!
    for (const f of b.farmerIds) out.push(ev('farm', w.participant(f), b.collectedAt, bid, [{ label: 'Milk batch', value: bid }]))
    const cc = w.participant(b.collectionCentreId)
    out.push(ev('collection_centre', cc, b.collectedAt, bid, [{ label: 'Volume', value: `${b.volumeLitres} L` }]))
    for (const tid of b.testIds) {
      const t = w.tests.get(tid)!
      out.push(ev('quality_testing', cc, t.testedAt, bid, [{ label: 'Evidence', value: `${t.lab}` }, { label: 'Evidence hash', value: t.evidenceHash }]))
    }
    if (b.decision) out.push(ev('processing', w.participant(b.decision.by), b.decision.at, bid, [{ label: 'Decision', value: `${b.status}: ${b.decision.reason}` }]))
  }
  out.push(ev('packaging', w.participant(lot.processorId), lot.producedAt, lot.inputBatchIds[0] ?? null, [{ label: 'Lot', value: lot.id }, { label: 'Carton', value: pkg.cartonId }]))
  for (const s of w.shipmentsForCarton(pkg.cartonId)) {
    const to = w.participant(s.toId)
    if (to.role === 'distributor' || to.role === 'retailer') out.push(ev(to.role, to, s.receivedAt ?? s.dispatchedAt, null, [{ label: 'Shipment', value: s.id }]))
  }
  return out
}

/* -------------------------- investigations & overview ---------------------- */

/**
 * When a Gemini narrative passed the citation guard, its summary and reasoning are served in place of
 * the deterministic text (so existing screens show it unchanged); the deterministic text is always
 * kept under `analysis`, and `narrative` says which version is shown and why.
 */
export function presentInvestigation(c: InvestigationCase, n: Narrative | null = null) {
  const useGemini = n?.source === 'gemini'
  return {
    ...presentInvestigationBase(c),
    summary: useGemini ? n!.summary : c.summary,
    reasoning: useGemini ? n!.reasoning : c.reasoning,
    analysis: { summary: c.summary, reasoning: c.reasoning, engine: 'deterministic evidence engine' },
    narrative: n ? { source: n.source, model: n.model, generatedAt: n.generatedAt, rejectedReason: n.rejectedReason } : { source: 'deterministic' as const, model: null, generatedAt: null, rejectedReason: 'Gemini narration not generated' },
  }
}

function presentInvestigationBase(c: InvestigationCase) {
  return {
    caseId: c.caseId,
    risk: c.risk,
    status: c.status,
    title: c.title,
    region: c.region,
    suspectedDistributorId: c.suspectedDistributorId,
    batchIds: c.batchIds,
    duplicateEvents: c.duplicateEvents,
    complaintCount: c.complaintCount,
    affectedRetailerIds: c.affectedRetailerIds,
    openedAt: c.openedAt,
    summary: c.summary,
    reasoning: c.reasoning,
    evidence: c.evidence,
    recommendations: c.recommendations.map((r) => ({ ...r, proposalId: r.proposalId ?? null })),
    humanReview: c.humanReview,
    scanEvents: c.scanEvents,
    complaintIds: c.complaintIds,
    movements: c.movements,
    provenance: c.provenance,
  }
}

export const presentInvestigationSummary = (c: InvestigationCase) => {
  const { caseId, risk, status, title, region, suspectedDistributorId, batchIds, duplicateEvents, complaintCount, affectedRetailerIds, openedAt, provenance } = presentInvestigationBase(c)
  return { caseId, risk, status, title, region, suspectedDistributorId, batchIds, duplicateEvents, complaintCount, affectedRetailerIds, openedAt, provenance }
}

export function presentOverview(state: AppState) {
  const w = state.world
  const assessments = assessAll(w)
  const cases = [...state.cases.values()]
  const anomalousIds = new Set(cases.flatMap((c) => c.scanEvents.filter((s) => !s.onRecordedRoute).map((s) => s.id)))
  const day = (iso: string) => iso.slice(0, 10)
  const byDay = new Map<string, { scans: number; duplicates: number }>()
  // Public metrics count only token-verified scans: anyone can submit untokened ones, which are
  // recorded but must not inflate the dashboard (the same rule as duplicate detection).
  const counted = w.scans.filter((s) => s.tokenValid)
  for (const s of counted) {
    const d = byDay.get(day(s.at)) ?? { scans: 0, duplicates: 0 }
    d.scans++
    if (anomalousIds.has(s.id)) d.duplicates++
    byDay.set(day(s.at), d)
  }
  const dates = [...byDay.keys()].sort()
  const regions = new Map<string, number>()
  for (const c of w.complaints) {
    const area = (c.matchedRetailerId && w.participants.get(c.matchedRetailerId)?.location.area) || 'Unmatched'
    regions.set(area, (regions.get(area) ?? 0) + 1)
  }
  const retailerClusters = [...new Set(cases.flatMap((c) => c.affectedRetailerIds))].sort().map((rid) => {
    const r = w.participant(rid)
    return {
      retailerId: rid,
      name: r.name,
      area: r.location.area,
      anomalies: cases.reduce((n, c) => n + c.scanEvents.filter((s) => !s.onRecordedRoute && s.location.area === r.location.area).length, 0),
      complaints: w.complaints.filter((c) => c.matchedRetailerId === rid).length,
    }
  })
  const statuses = new Map<string, number>()
  cases.forEach((c) => statuses.set(c.status, (statuses.get(c.status) ?? 0) + 1))
  return {
    metrics: {
      verificationEvents: counted.length,
      registeredIdentities: w.packages.size,
      suspiciousDuplicates: [...assessments.values()].filter((a) => a.assessment === 'suspicious').length,
      complaints: w.complaints.length,
      openInvestigations: cases.filter((c) => c.status !== 'resolved').length,
      highRiskClusters: cases.filter((c) => c.risk === 'high').length,
    },
    duplicateActivity: dates.map((date) => ({ date, duplicates: byDay.get(date)!.duplicates, scans: byDay.get(date)!.scans })),
    complaintsByRegion: [...regions].map(([region, complaints]) => ({ region, complaints })).sort((a, b) => b.complaints - a.complaints || a.region.localeCompare(b.region)),
    suspiciousDistribution: dates.filter((d) => byDay.get(d)!.duplicates > 0).map((date) => ({ date, events: byDay.get(date)!.duplicates })),
    retailerClusters,
    investigationStatus: [...statuses].map(([status, count]) => ({ status, count })),
    relatedBatches: [...new Set(cases.flatMap((c) => c.batchIds))].sort().map((batchId) => ({
      batchId,
      cases: cases.filter((c) => c.batchIds.includes(batchId)).length,
      duplicates: cases.reduce((n, c) => n + c.suspiciousPackageIds.filter((p) => w.packages.get(p)!.lotId === batchId).length, 0),
    })),
    provenance: 'offchain' as const,
  }
}
