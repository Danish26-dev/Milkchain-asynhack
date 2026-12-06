import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { createApp } from '../src/app.ts'
import { AgentDirectory } from '../src/api/agents.ts'
import { AGENT_ACCOUNTS, CONTRACTS } from '../src/integrations/agent-accounts.ts'
import { ensStub, USDC_SEPOLIA } from './ens-stub.ts'
import { loadConfig } from '../src/config.ts'
import { deriveToken } from '../src/package-identity/tokens.ts'
// Danish's schemas, imported read-only. A mismatch here is a contract break that his UI would hit.
import * as S from '../../src/services/api/schemas.ts'

const config = loadConfig({ NODE_ENV: 'test' })
let server: Server
let base: string
let state: Awaited<ReturnType<typeof createApp>>['state']

const admin = { Authorization: `Bearer ${config.ADMIN_API_KEY}` }

beforeAll(async () => {
  const created = await createApp(config, { ens: ensStub() })
  state = created.state
  await new Promise<void>((res) => {
    server = created.app.listen(0, res)
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterAll(() => new Promise((res) => server.close(res)))

async function get<T extends z.ZodTypeAny>(schema: T, path: string): Promise<z.infer<T>> {
  const r = await fetch(`${base}${path}`)
  expect(r.status, path).toBe(200)
  const parsed = schema.safeParse(await r.json())
  if (!parsed.success) throw new Error(`${path}: ${parsed.error.issues[0].path.join('.')}: ${parsed.error.issues[0].message}`)
  return parsed.data
}

describe('response shapes match the frontend contract', () => {
  it('participants', async () => {
    const page = await get(S.Page(S.Participant), '/participants?pageSize=100')
    expect(page.total).toBe(24)
    await get(S.Participant, '/participants/DIST-014')
  })
  it('batches, tests, lots, shipments', async () => {
    expect((await get(S.Page(S.MilkBatch), '/batches')).total).toBe(3)
    expect((await get(S.Page(S.QualityTest), '/quality-tests')).total).toBe(3)
    expect((await get(S.Page(S.ProductionLot), '/lots')).total).toBe(2)
    await get(S.ProductionLot, '/lots/MC-BLR-2026-001')
    expect((await get(S.Page(S.Shipment), '/shipments')).total).toBe(11)
  })
  it('overview, investigations, agents, governance, activity', async () => {
    const o = await get(S.Overview, '/intelligence/overview')
    expect(o.metrics.suspiciousDuplicates).toBe(state.truth.copiedPackageIds.length)
    const list = await get(S.Page(S.InvestigationSummary), '/investigations')
    expect(list.total).toBe(1)
    const c = await get(S.Investigation, `/investigations/${list.items[0].caseId}`)
    expect(c.suspectedDistributorId).toBe('DIST-014')
    expect((await get(S.Page(S.Agent), '/agents?pageSize=100')).total).toBe(4)
    await get(S.GovernanceState, '/governance')
    await get(S.Page(S.ActivityEvent), '/activity')
    await get(S.Page(S.Complaint), '/complaints')
  })
  it('wallet lookup for an unknown address returns no roles', async () => {
    const me = await get(S.Me, '/participants/by-address/0x000000000000000000000000000000000000dEaD')
    expect(me.roles).toEqual([])
  })
})

describe('consumer verification', () => {
  const id = (n: number) => `MC-PKG-${String(n).padStart(6, '0')}`
  const token = (n: number) => deriveToken(config.QR_TOKEN_SECRET, id(n))

  it('verified package returns a Merkle proof the frontend scheme accepts', async () => {
    const v = await get(S.Verification, `/packages/${id(100)}/verification?token=${token(100)}`)
    expect(v.status).toBe('verified')
    expect(v.proof?.scheme).toMatch(/^oz-standard-v1/)
    expect(v.tests.length).toBeGreaterThan(0)
    expect(v.journey.map((j) => j.stage)).toEqual(expect.arrayContaining(['farm', 'collection_centre', 'quality_testing', 'processing', 'packaging', 'distributor', 'retailer']))
  })

  it('a copied identity is reported suspicious with plain-language reasons', async () => {
    const v = await get(S.Verification, `/packages/${id(3)}/verification?token=${token(3)}`)
    expect(v.status).toBe('suspicious')
    expect(v.duplicateAssessment?.distinctLocations).toBeGreaterThanOrEqual(2)
    expect(v.statusReasons.length).toBeGreaterThan(0)
  })

  it('a repeat visit stays verified', async () => {
    const v = await get(S.Verification, `/packages/${id(10)}/verification?token=${token(10)}`)
    expect(v.status).toBe('verified')
    expect(v.duplicateAssessment?.scanCount).toBe(1)
  })

  it('a wrong token is invalid and an unknown id is unknown', async () => {
    expect((await get(S.Verification, `/packages/${id(100)}/verification?token=not-the-token`)).status).toBe('invalid')
    expect((await get(S.Verification, `/packages/${id(999999)}/verification`)).status).toBe('unknown')
  })

  it('GET never records a scan; POST /scans does, and reopening does not escalate status', async () => {
    const before = state.world.scans.length
    await get(S.Verification, `/packages/${id(120)}/verification?token=${token(120)}`)
    expect(state.world.scans.length).toBe(before)
    const body = JSON.stringify({ packageId: id(120), sessionId: 'browser-session-0001', token: token(120), location: { lat: 12.93, lng: 77.62, accuracyM: 40 } })
    for (let i = 0; i < 3; i++) {
      const r = await fetch(`${base}/scans`, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      expect(r.status).toBe(201)
      expect(S.Verification.parse((await r.json()).verification).status).toBe('verified')
    }
    expect(state.world.scans.length).toBe(before + 3)
  })

  it('rejects malformed ids with 400', async () => {
    const r = await fetch(`${base}/packages/not-an-id/verification`)
    expect(r.status).toBe(400)
    expect(typeof (await r.json()).message).toBe('string')
  })
})

describe('complaints', () => {
  const payload = (draft: string) => ({
    packageId: 'MC-PKG-000003',
    batchId: null,
    category: 'duplicate_qr',
    retailerName: 'Demo Retailer 0522',
    purchaseLocation: 'HSR Layout, Bengaluru',
    purchaseDate: '2026-12-05',
    description: 'The QR on this pack was already used somewhere else in the city.',
    approximateLocation: null,
    clientDraftId: draft,
  })

  it('accepts multipart exactly like the frontend sends it, and is idempotent', async () => {
    const send = () => {
      const f = new FormData()
      f.set('complaint', JSON.stringify(payload('draft-contract-1')))
      f.set('photo', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'p.png')
      return fetch(`${base}/complaints`, { method: 'POST', headers: { 'Idempotency-Key': 'draft-contract-1' }, body: f })
    }
    const before = state.world.complaints.length
    const a = await send()
    expect(a.status).toBe(201)
    const first = S.Complaint.parse(await a.json())
    const b = await send()
    expect(b.status).toBe(200)
    expect(S.Complaint.parse(await b.json()).id).toBe(first.id)
    expect(state.world.complaints.length).toBe(before + 1)
    expect(state.world.complaints.at(-1)!.attachments[0].sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('rejects an invalid complaint with field-level issues', async () => {
    const r = await fetch(`${base}/complaints`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload('draft-bad'), description: 'short' }) })
    expect(r.status).toBe(400)
    expect((await r.json()).issues[0].path).toBe('description')
  })

  it('never exposes complaint free text on the public endpoints', async () => {
    const r = await fetch(`${base}/complaints`)
    expect(JSON.stringify(await r.json())).not.toMatch(/already used somewhere else/)
  })

  it('full complaint detail needs an officer or admin key', async () => {
    const id = state.world.complaints[0].id
    expect((await fetch(`${base}/complaints/${id}/detail`)).status).toBe(401)
    expect((await fetch(`${base}/complaints/${id}/detail`, { headers: { Authorization: 'Bearer wrong-key-value-1234' } })).status).toBe(403)
    expect((await fetch(`${base}/complaints/${id}/detail`, { headers: admin })).status).toBe(200)
  })
})

describe('authorisation', () => {
  it('protects privileged endpoints', async () => {
    for (const [method, path] of [['POST', '/simulation/reset'], ['POST', '/simulation/run'], ['POST', '/investigations/analyze'], ['POST', '/packages/generate']] as const) {
      expect((await fetch(`${base}${path}`, { method })).status, path).toBe(401)
    }
  })

  it('the processor key can generate QR links but cannot reset the simulation', async () => {
    const proc = { Authorization: `Bearer ${config.PROCESSOR_API_KEY}`, 'content-type': 'application/json' }
    const r = await fetch(`${base}/packages/generate`, { method: 'POST', headers: proc, body: JSON.stringify({ lotId: 'MC-BLR-2026-002' }) })
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.issued).toBe(120)
    expect(body.items[0].qrLink).toMatch(/\/verify\/MC-PKG-\d{6}\?t=/)
    expect((await fetch(`${base}/simulation/reset`, { method: 'POST', headers: proc })).status).toBe(403)
  })
})

describe('on-chain integration surfaces', () => {
  it('the fleet is discovered from the milkchain.eth subtree, with ENSIP-28 consent and ENSIP-31 payments', async () => {
    const page = await get(S.Page(S.Agent), '/agents')
    expect(page.items.map((a) => a.ensName).sort()).toEqual(['distributor', 'investigator', 'processor', 'retailer'].map((l) => `${l}.milkchain.eth`))
    expect(page.items.every((a) => a.registered && a.status === 'online' && a.provenance === 'onchain')).toBe(true)
    const inv = page.items.find((a) => a.ensName === 'investigator.milkchain.eth')!
    expect(inv.role).toBe('investigator')
    expect(inv.registryId).toBe(`eip155:11155111:${CONTRACTS.erc8004IdentityRegistry}#11836`)
    expect(inv.account).toBe(AGENT_ACCOUNTS['investigator.milkchain.eth'])
    // Fields beyond the frontend schema, read from the raw response.
    const raw = (await (await fetch(`${base}/agents`)).json()) as { items: { ensName: string; accountConsent: string; paymentPreferences: { token: string | null }[] }[] }
    const rawInv = raw.items.find((a) => a.ensName === 'investigator.milkchain.eth')!
    expect(rawInv.accountConsent).toMatch(/verified/)
    expect(rawInv.paymentPreferences.map((p) => p.token?.toLowerCase() ?? null)).toEqual([USDC_SEPOLIA.toLowerCase(), null])
    expect(page.items.find((a) => a.ensName === 'processor.milkchain.eth')!.registryId).toBeNull()
  })

  it('an agent whose address has not signed ENSIP-28 consent is not trusted', async () => {
    const dir = new AgentDirectory(ensStub({ unconsented: ['distributor.milkchain.eth'] }))
    const d = await dir.present('distributor.milkchain.eth')
    expect(d.registered).toBe(false)
    expect(d.status).toBe('degraded')
    expect((await dir.present('processor.milkchain.eth')).registered).toBe(true)
  })

  it('resolve and capabilities return the ENS data and refuse names outside milkchain.eth', async () => {
    const r = await (await fetch(`${base}/agents/investigator.milkchain.eth/resolve`)).json()
    expect(r.accountConsent).toBe(true)
    expect(r.erc8004).toMatchObject({ agentId: '11836', verified: true })
    expect(r.records['agent-context']).toMatch(/investigator/)
    const c = await (await fetch(`${base}/agents/distributor.milkchain.eth/capabilities`)).json()
    expect(c.role).toBe('distributor')
    expect(c.allowedActions).not.toContain('modify_test_evidence')
    expect((await fetch(`${base}/agents/vitalik.eth/resolve`)).status).toBe(400)
    expect((await fetch(`${base}/agents/ghost.milkchain.eth/capabilities`)).status).toBe(404)
  })

  it('a registered lot carries its real commitment transaction', async () => {
    const lot = await get(S.ProductionLot, '/lots/MC-BLR-2026-001')
    expect(lot.commitment?.txHash).toMatch(/^0x[0-9a-f]{64}$/)
    expect(lot.commitment?.chainId).toBe(11155111)
    const v = await get(S.Verification, `/packages/MC-PKG-000100/verification?token=${deriveToken(config.QR_TOKEN_SECRET, 'MC-PKG-000100')}`)
    expect(v.batchCommitment?.root).toBe(v.proof?.root)
  })

  it('governance shows the governed account, the refusal and the officer-approved execution', async () => {
    const g = await get(S.GovernanceState, '/governance')
    expect(g.governedAccount).toBe(CONTRACTS.governedAccount)
    expect(g.executions.some((e) => e.outcome === 'rejected_by_policy' && e.actorRole === 'distributor' && e.chainRef)).toBe(true)
    expect(g.executions.some((e) => e.outcome === 'executed' && e.actorRole === 'food_safety_officer' && e.chainRef)).toBe(true)
    // ENS record writes are not Bloxchain executions.
    expect(g.executions.some((e) => /agent-context/.test(e.operation))).toBe(false)
    expect(g.executions).toHaveLength(6)
    const p = g.proposals.find((x) => x.caseId === 'MC-CASE-2026-001')!
    expect(p.status).toBe('executed')
    expect(p.onchainId).toMatch(/^0x[0-9a-f]{64}$/)
  })

  it('the case records the officer approval and links the recommendation to the on-chain proposal', async () => {
    const c = await get(S.Investigation, '/investigations/MC-CASE-2026-001')
    expect(c.humanReview.status).toBe('approved')
    expect(c.recommendations.find((r) => r.requiresApproval)?.proposalId).toMatch(/^PROP-ONCHAIN-/)
  })
})

describe('chain self-check', () => {
  it('reports 503 until a chain snapshot exists (no verifier in tests)', async () => {
    const r = await fetch(`${base}/chain/verification`)
    expect(r.status).toBe(503)
    expect((await r.json()).code).toBe('chain_pending')
  })
})

describe('contract additions from the frontend (cartons, scan recording)', () => {
  const id = (n: number) => `MC-PKG-${String(n).padStart(6, '0')}`
  const post = (body: unknown) => fetch(`${base}/scans`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

  it('lists a lot\'s cartons in the LotCarton shape', async () => {
    const page = await get(S.Page(S.LotCarton), '/lots/MC-BLR-2026-001/cartons?pageSize=4')
    expect(page.total).toBe(10)
    expect(page.items[0].packageIds).toHaveLength(24)
    expect(page.items[0].shipmentId).toMatch(/^MC-SHP-/)
  })

  it('aroundPackageId returns the page that contains that package\'s carton', async () => {
    const page = await get(S.Page(S.LotCarton), `/lots/MC-BLR-2026-001/cartons?pageSize=2&aroundPackageId=${id(100)}`)
    expect(page.items.some((c) => c.packageIds.includes(id(100)))).toBe(true)
    expect((await fetch(`${base}/lots/MC-BLR-2026-002/cartons?aroundPackageId=${id(1)}`)).status).toBe(404)
  })

  it('accepts the frontend POST /scans body and says a tokenless scan is not counted', async () => {
    // Exactly what src/services/api/http.ts recordScan sends today (no token).
    const r = await post({ packageId: id(130), sessionId: 'demo-phone-A', location: { lat: 12.9784, lng: 77.6408 }, source: 'consumer' })
    expect(r.status).toBe(201)
    const body = await r.json()
    expect(S.ScanRecorded.safeParse(body).success).toBe(true)
    expect(body.counted).toBe(false)
    expect(body.notCountedReason).toMatch(/No QR token/)
  })

  it('reproduces the Counterfeit Lab flow live when the QR token is forwarded', async () => {
    const pid = id(140)
    const t = deriveToken(config.QR_TOKEN_SECRET, pid)
    const scan = async (device: string, lat: number, lng: number) => S.ScanRecorded.parse(await (await post({ packageId: pid, sessionId: device, token: t, location: { lat, lng }, source: 'consumer' })).json())
    const a = await scan('demo-phone-A', 12.9784, 77.6408) // Indiranagar
    const b = await scan('demo-phone-A', 12.9784, 77.6408) // same phone again
    const c = await scan('demo-phone-B', 12.9698, 77.75) // Whitefield, ~12 km away
    expect(a.verification.duplicateAssessment?.assessment).not.toBe('suspicious')
    expect(b.verification.duplicateAssessment?.scanCount).toBe(1)
    expect(c.verification.duplicateAssessment?.assessment).toBe('suspicious')
    expect(c.verification.status).toBe('suspicious')
  })
})

describe('QR images and revocation', () => {
  const pid = 'MC-PKG-000190'
  const officer = { Authorization: `Bearer ${config.OFFICER_API_KEY}`, 'content-type': 'application/json' }
  const revoke = (headers: Record<string, string>, reason = 'Confirmed counterfeit sample seized at retailer') =>
    fetch(`${base}/packages/${pid}/revoke`, { method: 'POST', headers, body: JSON.stringify({ reason }) })

  it('serves a QR SVG to the processor only', async () => {
    expect((await fetch(`${base}/packages/${pid}/qr`)).status).toBe(401)
    const r = await fetch(`${base}/packages/${pid}/qr`, { headers: { Authorization: `Bearer ${config.PROCESSOR_API_KEY}` } })
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toMatch(/image\/svg\+xml/)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await r.text()).toMatch(/^<\?xml|<svg/)
  })

  it('requires officer or admin to revoke, and a real reason', async () => {
    expect((await revoke({ 'content-type': 'application/json' })).status).toBe(401)
    expect((await revoke({ Authorization: `Bearer ${config.PROCESSOR_API_KEY}`, 'content-type': 'application/json' })).status).toBe(403)
    expect((await revoke(officer, 'too short')).status).toBe(400)
  })

  it('revokes one-way and verification reports it', async () => {
    const token = deriveToken(config.QR_TOKEN_SECRET, pid)
    expect((await get(S.Verification, `/packages/${pid}/verification?token=${token}`)).status).toBe('verified')
    expect((await revoke(officer)).status).toBe(200)
    const v = await get(S.Verification, `/packages/${pid}/verification?token=${token}`)
    expect(v.status).toBe('revoked')
    expect(v.statusReasons[0]).toMatch(/counterfeit/)
    // The audit record names the credential that actually acted.
    const logged = state.world.activity.find((a) => a.title === `Package identity ${pid} revoked`)
    expect(logged?.actor).toBe('food_safety_officer (API key)')
    expect((await revoke(officer)).status).toBe(409)
    expect((await fetch(`${base}/packages/MC-PKG-999999/revoke`, { method: 'POST', headers: officer, body: JSON.stringify({ reason: 'Does not exist at all' }) })).status).toBe(404)
  })
})

describe('reset reproduces the same investigation', () => {
  it('produces an identical case after reset', async () => {
    const before = JSON.stringify(await (await fetch(`${base}/investigations/MC-CASE-2026-001`)).json())
    expect((await fetch(`${base}/simulation/run`, { method: 'POST', headers: admin })).status).toBe(200)
    const after = JSON.stringify(await (await fetch(`${base}/investigations/MC-CASE-2026-001`)).json())
    // Complaints submitted during this test file legitimately add evidence; compare the planted core.
    const a = JSON.parse(before)
    const b = JSON.parse(after)
    expect(b.suspectedDistributorId).toBe(a.suspectedDistributorId)
    expect(b.batchIds).toEqual(a.batchIds)
    expect(b.complaintCount).toBe(5)
    expect(b.risk).toBe('high')
  })
})
