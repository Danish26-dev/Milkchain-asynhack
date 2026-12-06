import type { z } from 'zod'
import { env } from '../../config/env'
import * as S from './schemas'
import { ApiError, type MilkChainApi } from './types'

const TIMEOUT_MS = 15_000

type Query = Record<string, string | number | undefined | null>

function qs(q: Query = {}) {
  const p = new URLSearchParams()
  Object.entries(q).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && p.set(k, String(v)))
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function request<T extends z.ZodTypeAny>(schema: T, path: string, init: RequestInit = {}): Promise<z.infer<T>> {
  if (!env.apiBaseUrl) throw new ApiError('config', 'The Milk Chain backend URL (VITE_API_BASE_URL) is not configured.', { endpoint: path })
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${env.apiBaseUrl}${path}`, { ...init, signal: ctrl.signal, headers: { Accept: 'application/json', ...init.headers } })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new ApiError('timeout', 'The Milk Chain backend did not respond in time.', { endpoint: path })
    throw new ApiError('network', navigator.onLine ? 'Could not reach the Milk Chain backend.' : 'You are offline.', { endpoint: path })
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 404) throw new ApiError('not_found', 'Record not found.', { status: 404, endpoint: path })
  if (!res.ok) {
    let msg = `Backend returned ${res.status}.`
    let code: string | undefined
    let issues: { path: string; message: string }[] | undefined
    try {
      // { message, code, issues?: [{ path, message }] } (docs/API.md "Conventions")
      const body = await res.json()
      if (typeof body?.message === 'string') msg = body.message
      if (typeof body?.code === 'string') code = body.code
      if (Array.isArray(body?.issues))
        issues = body.issues
          .filter((i: unknown): i is { path: unknown; message: unknown } => !!i && typeof i === 'object')
          .map((i: { path: unknown; message: unknown }) => ({ path: Array.isArray(i.path) ? i.path.join('.') : String(i.path ?? ''), message: String(i.message ?? '') }))
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError('http', msg, { status: res.status, endpoint: path, code, issues })
  }

  const json = await res.json().catch(() => {
    throw new ApiError('contract', 'Backend returned a non-JSON response.', { endpoint: path })
  })
  const parsed = schema.safeParse(json)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ApiError('contract', `Response did not match the agreed contract at "${issue?.path.join('.') || '(root)'}": ${issue?.message}`, { endpoint: path })
  }
  return parsed.data
}

const get = <T extends z.ZodTypeAny>(schema: T, path: string, q?: Query) => request(schema, `${path}${qs(q)}`)

/** Live adapter for Omkar's backend. Endpoint paths follow docs/FRONTEND_INTEGRATION.md. */
export const httpApi: MilkChainApi = {
  kind: 'live',

  verifyPackage: (id, opts) => get(S.Verification, `/packages/${encodeURIComponent(id)}/verification`, { token: opts?.token }),

  submitComplaint: (input, files) => {
    const body = new FormData()
    body.set('complaint', JSON.stringify(input))
    if (files.photo) body.set('photo', files.photo)
    if (files.invoice) body.set('invoice', files.invoice)
    return request(S.Complaint, '/complaints', { method: 'POST', body, headers: { 'Idempotency-Key': input.clientDraftId } })
  },
  getComplaint: (id) => get(S.Complaint, `/complaints/${encodeURIComponent(id)}`),
  listComplaints: (q) => get(S.Page(S.Complaint), '/complaints', q),

  getMe: (address) => get(S.Me, `/participants/by-address/${address}`),

  listParticipants: (q) => get(S.Page(S.Participant), '/participants', q),
  getParticipant: (id) => get(S.Participant, `/participants/${encodeURIComponent(id)}`),

  listBatches: (q) => get(S.Page(S.MilkBatch), '/batches', q),
  listQualityTests: (q) => get(S.Page(S.QualityTest), '/quality-tests', q),
  listLots: (q) => get(S.Page(S.ProductionLot), '/lots', q),
  getLot: (id) => get(S.ProductionLot, `/lots/${encodeURIComponent(id)}`),
  listShipments: (q) => get(S.Page(S.Shipment), '/shipments', q),
  listLotCartons: (id, q) => get(S.Page(S.LotCarton), `/lots/${encodeURIComponent(id)}/cartons`, q),
  // The Counterfeit Lab is a simulation. Refusing here means it can never post synthetic scans
  // to the production backend, even if the lab were rendered in live mode by mistake.
  recordScan: async () => {
    throw new ApiError('config', 'The counterfeit simulation runs only in demo mode. It never sends scans to the live backend.')
  },
  // Backend contract: POST /scans (docs/API.md). The QR token is forwarded unchanged; without it the
  // backend records the scan but reports counted: false with a plain-language reason.
  submitScan: (id, scan) =>
    request(S.ScanRecorded, '/scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageId: id,
        sessionId: scan.sessionId,
        ...(scan.token ? { token: scan.token } : {}),
        ...(scan.location ? { location: { lat: scan.location.lat, lng: scan.location.lng, ...(scan.location.accuracyM != null ? { accuracyM: Math.round(scan.location.accuracyM) } : {}) } } : {}),
        source: 'consumer',
      }),
    }),

  getOverview: () => get(S.Overview, '/intelligence/overview'),
  listInvestigations: (q) => get(S.Page(S.InvestigationSummary), '/investigations', q),
  getInvestigation: (id) => get(S.Investigation, `/investigations/${encodeURIComponent(id)}`),

  listAgents: async () => (await get(S.Page(S.Agent), '/agents', { pageSize: 100 })).items,
  getGovernance: () => get(S.GovernanceState, '/governance'),
  listActivity: (q) => get(S.Page(S.ActivityEvent), '/activity', q),
}
