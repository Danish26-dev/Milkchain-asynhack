import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { Hex } from 'viem'
import { verifyPackageProof } from '../../../lib/merkle'
import * as S from '../schemas'
import { demoApi } from './demoApi'

/** Demo fixtures must satisfy the same contract as the live API, or they would hide integration bugs. */
describe('demo adapter honours the API contract', () => {
  it.each(['MC-PKG-008912', 'MC-PKG-004417', 'MC-PKG-013377', 'MC-PKG-999999', 'NOT-AN-ID'])('verification %s matches schema', async (id) => {
    const v = await demoApi.verifyPackage(id)
    expect(() => S.Verification.parse(v)).not.toThrow()
    expect(v.provenance).toBe('demo')
  })

  it('maps scenario packages to the right status', async () => {
    expect((await demoApi.verifyPackage('MC-PKG-008912')).status).toBe('verified')
    expect((await demoApi.verifyPackage('MC-PKG-004417')).status).toBe('suspicious')
    expect((await demoApi.verifyPackage('MC-PKG-013377')).status).toBe('revoked')
    expect((await demoApi.verifyPackage('MC-PKG-999999')).status).toBe('unknown')
    expect((await demoApi.verifyPackage('hello')).status).toBe('invalid')
  })

  it('returns proofs that verify, and never claims an on-chain commitment', async () => {
    const v = await demoApi.verifyPackage('MC-PKG-008912')
    expect(v.batchCommitment ?? null).toBeNull()
    const r = verifyPackageProof({ scheme: v.proof!.scheme, packageId: v.packageId, lotId: v.lotId!, leaf: v.proof!.leaf as Hex, proof: v.proof!.proof as Hex[], root: v.proof!.root as Hex })
    expect(r.ok).toBe(true)
  })

  it('collections match their schemas', async () => {
    S.Overview.parse(await demoApi.getOverview())
    S.GovernanceState.parse(await demoApi.getGovernance())
    S.Page(S.Participant).parse(await demoApi.listParticipants({}))
    S.Page(S.MilkBatch).parse(await demoApi.listBatches({}))
    S.Page(S.QualityTest).parse(await demoApi.listQualityTests({}))
    S.Page(S.ProductionLot).parse(await demoApi.listLots({}))
    S.Page(S.Shipment).parse(await demoApi.listShipments({}))
    S.Page(S.InvestigationSummary).parse(await demoApi.listInvestigations({}))
    S.Page(S.Complaint).parse(await demoApi.listComplaints({}))
    S.Page(S.ActivityEvent).parse(await demoApi.listActivity({}))
    for (const a of await demoApi.listAgents()) S.Agent.parse(a)
    S.Investigation.parse(await demoApi.getInvestigation('MC-INV-001'))
  })

  it('every demo record is marked as demo and none carries a transaction hash', async () => {
    const all = [
      ...(await demoApi.listActivity({ pageSize: 500 })).items,
      ...(await demoApi.getGovernance()).proposals,
      ...(await demoApi.getGovernance()).executions,
      ...(await demoApi.listLots({})).items,
    ]
    for (const r of all) {
      expect(r.provenance).toBe('demo')
      expect('chainRef' in r ? r.chainRef : (r as { commitment: unknown }).commitment).toBeNull()
    }
  })

  it('no agent is presented as registered', async () => {
    for (const a of await demoApi.listAgents()) expect(a.registered).toBe(false)
  })

  it('paginates', async () => {
    const p1 = await demoApi.listComplaints({ page: 1, pageSize: 5 })
    const p2 = await demoApi.listComplaints({ page: 2, pageSize: 5 })
    expect(p1.items).toHaveLength(5)
    expect(p1.total).toBe(15)
    expect(p2.items[0].id).not.toBe(p1.items[0].id)
  })

  it('stores a demo complaint locally and can read it back', async () => {
    const c = await demoApi.submitComplaint(
      { packageId: 'MC-PKG-008912', batchId: 'MC-BLR-2026-001', category: 'other', retailerName: 'Shop', purchaseLocation: 'Malleshwaram', purchaseDate: '2026-12-04', description: 'A description that is long enough.', approximateLocation: null, clientDraftId: 'x' },
      {},
    )
    S.Complaint.parse(c)
    expect(c.reference).toMatch(/^DEMO-RPT-/)
    expect((await demoApi.getComplaint(c.id)).id).toBe(c.id)
  })
})
