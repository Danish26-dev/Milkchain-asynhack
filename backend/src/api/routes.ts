import { Router, json, type Request } from 'express'
import multer from 'multer'
import { z } from 'zod'
import type { AppState } from '../state.ts'
import { HttpError, rateLimit, requireRole } from './middleware.ts'
import { paginate, presentComplaint, presentInvestigation, presentInvestigationSummary, presentLot, presentOverview, presentParticipant, presentTest, presentVerification, riskByParticipant } from './presenters.ts'
import { AGENT_DEFS, presentAgent, SEPOLIA_CHAIN_ID } from './agents.ts'
import { submitComplaint } from '../complaints/service.ts'
import { recordScan } from '../package-identity/scans.ts'
import { qrLink } from '../package-identity/tokens.ts'
import { packageQrSvg } from '../package-identity/qr.ts'
import { revokePackage, RevocationError } from '../package-identity/revocation.ts'
import { ROLE_ACTIONS } from '../agents/roles.ts'

const PackageIdParam = z.string().regex(/^MC-PKG-\d{6}$/i, 'expected a package id like MC-PKG-000123')
const PageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) })
const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const MAX_UPLOAD = 5 * 1024 * 1024

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD, files: 2, fields: 5 },
  fileFilter: (_req, file, cb) => cb(null, /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.mimetype)),
})

/** The state is read through a getter because POST /simulation/reset replaces its contents. */
export function buildRouter(state: AppState): Router {
  const r = Router()
  const cfg = state.config
  const admin = requireRole(cfg, 'administrator')
  const processorOrAdmin = requireRole(cfg, 'processor')
  const officerOrAdmin = requireRole(cfg, 'food_safety_officer')
  const publicWrite = rateLimit({ windowMs: 60_000, max: 60, bucket: 'public-write' })
  const q = (req: Request) => PageQuery.parse(req.query)
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

  r.get('/health', (_req, res) => {
    res.json({ status: 'ok', mode: 'simulation', scenarioSeeded: state.world.packages.size > 0, packages: state.world.packages.size, scans: state.world.scans.length, cases: state.cases.size })
  })

  /* ----------------------------- package identity ---------------------------- */

  const verification = (req: Request) => presentVerification(state, PackageIdParam.parse(req.params.id).toUpperCase(), str(req.query.token) ?? str(req.query.t) ?? null)
  // Contract path (FRONTEND_INTEGRATION.md) and the brief's alias. Read-only: GET never records a scan.
  r.get('/packages/:id/verification', (req, res) => res.json(verification(req)))
  r.get('/packages/:id/verify', (req, res) => res.json(verification(req)))

  r.get('/packages/:id', (req, res) => {
    const id = PackageIdParam.parse(req.params.id).toUpperCase()
    const p = state.world.packages.get(id)
    if (!p) throw new HttpError(404, 'Package not found.', 'not_found')
    res.json({ id: p.id, lotId: p.lotId, cartonId: p.cartonId, status: p.status, issuedAt: p.issuedAt, revokedAt: p.revokedAt })
  })

  const Scan = z.object({
    packageId: PackageIdParam,
    sessionId: z.string().min(8).max(100),
    token: z.string().max(64).nullish(),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracyM: z.number().min(0).nullish() }).nullish(),
    source: z.enum(['consumer', 'retailer', 'distributor']).default('consumer'),
  })
  r.post('/scans', publicWrite, json({ limit: '10kb' }), (req, res) => {
    const body = Scan.parse(req.body)
    const packageId = body.packageId.toUpperCase()
    const scan = recordScan(state.world, { ...body, packageId })
    // Only scans carrying the package's QR token count towards duplicate detection. Without that rule anyone
    // could flag a genuine package by submitting its public id from several "devices". Say so explicitly.
    const notCountedReason = scan.tokenValid ? null : body.token ? 'The QR token does not match this package, so this scan is treated as a forgery attempt.' : 'No QR token was supplied (the id was typed or the link had no ?t=), so this scan is recorded but not counted.'
    res.status(201).json({ scanId: scan.id, recordedAt: scan.at, counted: scan.tokenValid, notCountedReason, verification: presentVerification(state, packageId, body.token ?? null) })
  })

  r.post('/packages/generate', processorOrAdmin, json({ limit: '10kb' }), (req, res) => {
    const { lotId } = z.object({ lotId: z.string().min(1) }).parse(req.body)
    const lot = state.world.lots.get(lotId)
    if (!lot) throw new HttpError(404, 'Lot not found.', 'not_found')
    const pkgs = [...state.world.packages.values()].filter((p) => p.lotId === lotId)
    // Identities are issued when the processor registers the lot, so this is idempotent: it returns
    // the printable QR links for the issued identities and never mints a second set.
    res.json({
      lotId,
      issued: pkgs.length,
      cartons: [...state.world.cartons.values()].filter((c) => c.lotId === lotId).length,
      merkleRoot: lot.merkleRoot,
      idempotent: true,
      items: pkgs.map((p) => ({ packageId: p.id, cartonId: p.cartonId, qrLink: qrLink(cfg.PUBLIC_APP_URL, cfg.QR_TOKEN_SECRET, p.id) })),
    })
  })

  // Printable QR for one package. The link embeds the secret token, so it is processor/admin only.
  r.get('/packages/:id/qr', processorOrAdmin, async (req, res) => {
    const id = PackageIdParam.parse(req.params.id).toUpperCase()
    if (!state.world.packages.has(id)) throw new HttpError(404, 'Package not found.', 'not_found')
    res.type('image/svg+xml').set('Cache-Control', 'no-store').send(await packageQrSvg(cfg.PUBLIC_APP_URL, cfg.QR_TOKEN_SECRET, id))
  })

  // One-way. A revoked identity verifies as `revoked`; it is never re-activated.
  r.post('/packages/:id/revoke', officerOrAdmin, json({ limit: '5kb' }), (req, res) => {
    const id = PackageIdParam.parse(req.params.id).toUpperCase()
    const { reason } = z.object({ reason: z.string().trim().min(10).max(200) }).parse(req.body)
    try {
      const p = revokePackage(state.world, id, reason, 'food_safety_officer')
      res.json({ id: p.id, status: p.status, revokedAt: p.revokedAt, revokedReason: p.revokedReason })
    } catch (e) {
      if (e instanceof RevocationError) throw new HttpError(e.code === 'not_found' ? 404 : 409, e.message, e.code)
      throw e
    }
  })

  /* --------------------------------- complaints ------------------------------ */

  r.post('/complaints', publicWrite, upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'invoice', maxCount: 1 }]), json({ limit: '50kb' }), (req, res) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>
    const raw = typeof req.body?.complaint === 'string' ? safeParse(req.body.complaint) : req.body
    const idem = req.get('idempotency-key')
    const withDraft = idem && raw && typeof raw === 'object' && !(raw as Record<string, unknown>).clientDraftId ? { ...raw, clientDraftId: idem } : raw
    const uploads = (['photo', 'invoice'] as const).flatMap((k) => (files[k] ?? []).map((f) => ({ kind: k, mime: f.mimetype, buffer: f.buffer })))
    const { complaint, created } = submitComplaint(state.world, withDraft, uploads)
    // A new complaint may change an open case, so the investigator re-correlates immediately.
    if (created) state.runAnalysis()
    res.status(created ? 201 : 200).json(presentComplaint(complaint, state.world))
  })
  r.get('/complaints', (req, res) => {
    const { page, pageSize } = q(req)
    const caseId = str(req.query.caseId)
    const all = state.world.complaints.filter((c) => !caseId || c.caseId === caseId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    const p = paginate(all, page, pageSize)
    res.json({ ...p, items: p.items.map((c) => presentComplaint(c, state.world)) })
  })
  r.get('/complaints/:id', (req, res) => {
    const c = state.world.complaints.find((x) => x.id === req.params.id || x.reference === req.params.id)
    if (!c) throw new HttpError(404, 'Complaint not found.', 'not_found')
    res.json(presentComplaint(c, state.world))
  })
  // Full complaint (free text, retailer, location). Officers only: this is the confidential record.
  r.get('/complaints/:id/detail', officerOrAdmin, (req, res) => {
    const c = state.world.complaints.find((x) => x.id === req.params.id)
    if (!c) throw new HttpError(404, 'Complaint not found.', 'not_found')
    res.json(c)
  })

  /* ----------------------------- participants / chain ------------------------- */

  r.get('/participants/by-address/:address', (req, res) => {
    const address = String(req.params.address)
    if (!ADDRESS.test(address)) throw new HttpError(400, 'Invalid address.', 'bad_address')
    const p = [...state.world.participants.values()].find((x) => x.walletAddress?.toLowerCase() === address.toLowerCase())
    // No wallets are bound to simulated participants yet; an unknown address has no roles.
    res.json({ address, participantId: p?.id ?? null, roles: p ? [p.role] : [], displayName: p?.name ?? null })
  })
  r.get('/participants', (req, res) => {
    const { page, pageSize } = q(req)
    const risks = riskByParticipant(state)
    const role = str(req.query.role)
    const risk = str(req.query.risk)
    const area = str(req.query.area)?.toLowerCase()
    const all = [...state.world.participants.values()]
      .map((p) => presentParticipant(state, p, risks))
      .filter((p) => (!role || p.role === role) && (!risk || p.risk === risk) && (!area || p.location.area.toLowerCase().includes(area)))
    res.json(paginate(all, page, pageSize))
  })
  r.get('/participants/:id', (req, res) => {
    const p = state.world.participants.get(String(req.params.id))
    if (!p) throw new HttpError(404, 'Participant not found.', 'not_found')
    res.json(presentParticipant(state, p))
  })
  r.get('/supply-chain/entities', (_req, res) => {
    const risks = riskByParticipant(state)
    res.json({ items: [...state.world.participants.values()].map((p) => presentParticipant(state, p, risks)) })
  })
  r.get('/supply-chain/network', (_req, res) => {
    const w = state.world
    res.json({
      participants: [...w.participants.values()].map((p) => ({ id: p.id, role: p.role, name: p.name, location: p.location })),
      edges: [...w.shipments.values()].map((s) => ({ shipmentId: s.id, from: s.fromId, to: s.toId, cartons: s.cartonIds.length, status: s.status })),
      provenance: 'offchain',
    })
  })

  /* ----------------------------- batches, lots, shipments --------------------- */

  r.get('/batches', (req, res) => {
    const { page, pageSize } = q(req)
    const cc = str(req.query.collectionCentreId)
    const farmer = str(req.query.farmerId)
    const all = [...state.world.batches.values()].filter((b) => (!cc || b.collectionCentreId === cc) && (!farmer || b.farmerIds.includes(farmer))).map(({ decision: _d, ...b }) => b)
    res.json(paginate(all, page, pageSize))
  })
  r.get('/batches/:id', (req, res) => {
    const id = String(req.params.id)
    const b = state.world.batches.get(id)
    if (b) return void res.json({ ...b, tests: b.testIds.map((t) => presentTest(state.world.tests.get(t)!)) })
    if (state.world.lots.has(id)) return void res.json(presentLot(state.world, id))
    throw new HttpError(404, 'Batch not found.', 'not_found')
  })
  r.get('/quality-tests', (req, res) => {
    const { page, pageSize } = q(req)
    const batchId = str(req.query.batchId)
    res.json(paginate([...state.world.tests.values()].filter((t) => !batchId || t.batchId === batchId).map(presentTest), page, pageSize))
  })
  r.get('/lots', (req, res) => {
    const { page, pageSize } = q(req)
    const pid = str(req.query.processorId)
    res.json(paginate([...state.world.lots.values()].filter((l) => !pid || l.processorId === pid).map((l) => presentLot(state.world, l.id)), page, pageSize))
  })
  // Cartons of a lot with their package ids. `aroundPackageId` returns the page that contains that package's carton.
  r.get('/lots/:id/cartons', (req, res) => {
    const lotId = String(req.params.id)
    if (!state.world.lots.has(lotId)) throw new HttpError(404, 'Lot not found.', 'not_found')
    const { pageSize } = q(req)
    let { page } = q(req)
    const cartons = [...state.world.cartons.values()].filter((c) => c.lotId === lotId).sort((a, b) => a.id.localeCompare(b.id))
    const around = str(req.query.aroundPackageId)
    if (around) {
      const pkg = state.world.packages.get(PackageIdParam.parse(around).toUpperCase())
      if (!pkg || pkg.lotId !== lotId) throw new HttpError(404, 'Package not found in this lot.', 'not_found')
      page = Math.floor(cartons.findIndex((c) => c.id === pkg.cartonId) / pageSize) + 1
    }
    const items = cartons.map((c) => ({ cartonId: c.id, lotId: c.lotId, packageIds: [...c.packageIds], shipmentId: state.world.shipmentsForCarton(c.id).at(-1)?.id ?? null, provenance: 'offchain' as const }))
    res.json(paginate(items, page, pageSize))
  })

  r.get('/lots/:id', (req, res) => {
    if (!state.world.lots.has(String(req.params.id))) throw new HttpError(404, 'Lot not found.', 'not_found')
    res.json(presentLot(state.world, String(req.params.id)))
  })
  r.get('/shipments', (req, res) => {
    const { page, pageSize } = q(req)
    const pid = str(req.query.participantId)
    const status = str(req.query.status)
    const all = [...state.world.shipments.values()].filter((s) => (!pid || s.fromId === pid || s.toId === pid) && (!status || s.status === status))
    res.json(paginate(all, page, pageSize))
  })

  /* --------------------------------- investigations -------------------------- */

  r.get('/intelligence/overview', (_req, res) => res.json(presentOverview(state)))
  r.get('/investigations', (req, res) => {
    const { page, pageSize } = q(req)
    const risk = str(req.query.risk)
    const status = str(req.query.status)
    const all = [...state.cases.values()].filter((c) => (!risk || c.risk === risk) && (!status || c.status === status))
    res.json(paginate(all.map(presentInvestigationSummary), page, pageSize))
  })
  r.get('/investigations/:id', (req, res) => {
    const c = state.cases.get(String(req.params.id))
    if (!c) throw new HttpError(404, 'Investigation not found.', 'not_found')
    res.json(presentInvestigation(c))
  })
  r.post('/investigations/analyze', officerOrAdmin, (_req, res) => {
    const cases = state.runAnalysis()
    res.json({ analysedAt: new Date().toISOString(), casesOpened: cases.length, cases: cases.map(presentInvestigationSummary) })
  })
  r.post('/investigations/:id/propose-action', admin, json({ limit: '10kb' }), (req, res) => {
    const c = state.cases.get(String(req.params.id))
    if (!c) throw new HttpError(404, 'Investigation not found.', 'not_found')
    const { recommendationId } = z.object({ recommendationId: z.string().min(1) }).parse(req.body)
    const rec = c.recommendations.find((x) => x.id === recommendationId)
    if (!rec) throw new HttpError(404, 'Recommendation not found.', 'not_found')
    if (!rec.requiresApproval) throw new HttpError(409, 'This recommendation does not require a governance proposal.', 'not_applicable')
    if (rec.proposalId) throw new HttpError(409, 'A proposal already exists for this recommendation.', 'already_proposed')
    const id = `PROP-${String(++state.seq.proposal).padStart(4, '0')}`
    state.proposals.push({
      id,
      onchainId: null,
      caseId: c.caseId,
      action: rec.action,
      riskExplanation: rec.rationale,
      evidenceRefs: c.evidence.filter((e) => e.kind === 'duplicate_scan' || e.kind === 'complaint').map((e) => e.id).slice(0, 20),
      distributorId: c.suspectedDistributorId,
      batchIds: c.batchIds,
      requiredApproval: 'Food-safety officer approval, then separate broadcaster execution',
      proposedBy: 'investigator.milkchain.eth',
      proposedAt: c.openedAt,
      status: 'pending',
      chainRef: null,
      provenance: 'offchain',
    })
    rec.proposalId = id
    res.status(201).json({ proposalId: id, status: 'pending', onchain: false, note: 'Recorded off-chain. On-chain submission to the governed account arrives with the Bloxchain milestone.' })
  })

  /* --------------------------- agents, governance, activity ------------------- */

  r.get('/agents', (_req, res) => {
    const items = AGENT_DEFS.map(presentAgent)
    res.json({ items, page: 1, pageSize: items.length, total: items.length })
  })
  r.get('/governance', (_req, res) => {
    const allowed = (['processor', 'distributor', 'retailer'] as const).flatMap((role) => ROLE_ACTIONS[role].map((operation) => ({ operation, role })))
    const ops = [...new Set(allowed.map((a) => a.operation))].map((operation) => ({ operation, allowedRoles: allowed.filter((a) => a.operation === operation).map((a) => a.role) }))
    res.json({
      governedAccount: null,
      chainId: SEPOLIA_CHAIN_ID,
      roles: [],
      allowedOperations: ops,
      proposals: state.proposals,
      executions: [],
      provenance: 'offchain',
    })
  })
  r.get('/activity', (req, res) => {
    const { page, pageSize } = q(req)
    const type = str(req.query.type)
    const provenance = str(req.query.provenance)
    const all = state.world.activity.filter((a) => (!type || a.type === type) && (!provenance || a.provenance === provenance)).sort((a, b) => b.at.localeCompare(a.at))
    res.json(paginate(all, page, pageSize))
  })

  /* --------------------------------- simulation ------------------------------ */

  const resetRoute = admin
  r.post('/simulation/run', resetRoute, (_req, res) => {
    state.reset()
    const cases = state.runAnalysis()
    res.json({ seeded: true, participants: state.world.participants.size, packages: state.world.packages.size, scans: state.world.scans.length, complaints: state.world.complaints.length, casesOpened: cases.length })
  })
  r.post('/simulation/reset', resetRoute, (_req, res) => {
    state.reset()
    res.json({ seeded: true, casesOpened: 0, note: 'World rebuilt from the deterministic seed. Call POST /investigations/analyze to re-run the investigator.' })
  })

  return r
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'The "complaint" field is not valid JSON.', 'bad_json')
  }
}
