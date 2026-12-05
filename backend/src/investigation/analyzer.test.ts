import { describe, expect, it } from 'vitest'
import { loadConfig } from '../config.ts'
import { buildWorld } from '../simulation/scenario.ts'
import { analyze, validateCitations } from './analyzer.ts'

const config = loadConfig({ NODE_ENV: 'test' })
const { world, truth } = buildWorld(config)
const [c] = analyze(world)

describe('master investigation analysis', () => {
  it('opens exactly one case for the planted infiltration', () => {
    expect(analyze(world)).toHaveLength(1)
    expect(c.caseId).toBe('MC-CASE-2026-001')
  })

  it('identifies the planted distributor from records alone, with strong attribution', () => {
    expect(c.suspectedDistributorId).toBe(truth.maliciousDistributorId)
    expect(c.attribution.confidence).toBe('strong')
    expect(c.risk).toBe('high')
  })

  it('finds the copied identities and the affected lots', () => {
    expect(c.suspiciousPackageIds.sort()).toEqual([...truth.copiedPackageIds].sort())
    expect(c.watchPackageIds.sort()).toEqual([...truth.unconfirmedCopiedPackageIds].sort())
    expect(c.batchIds).toEqual(truth.affectedLotIds)
  })

  it('only implicates retailers in the suspect distributor network', () => {
    for (const r of c.affectedRetailerIds) expect(world.participant(r).distributorId).toBe(truth.maliciousDistributorId)
    expect(c.affectedRetailerIds.every((r) => truth.counterfeitRetailerIds.includes(r))).toBe(true)
  })

  it('links the five relevant complaints and leaves the unrelated one out', () => {
    expect(c.complaintCount).toBe(5)
    expect(c.unlinkedComplaintIds).toHaveLength(1)
    const noise = world.complaints.find((x) => x.id === c.unlinkedComplaintIds[0])!
    expect(noise.matchedRetailerId).toBe('RTL-0233')
  })

  it('cites only evidence that exists', () => {
    expect(validateCitations(c)).toEqual({ ok: true, unknown: [] })
    expect(c.evidence.length).toBeGreaterThan(10)
  })

  it('rejects a narrative that cites a record that does not exist', () => {
    const forged = { ...c, reasoning: [...c.reasoning, 'See SCAN-999999 for proof.'] }
    expect(validateCitations(forged)).toEqual({ ok: false, unknown: ['SCAN-999999'] })
  })

  it('never presents simulated tests as real laboratory results', () => {
    const tests = c.evidence.filter((e) => e.kind === 'test_evidence')
    expect(tests.length).toBeGreaterThan(0)
    expect(tests.every((t) => /Simulated/.test(t.description))).toBe(true)
    expect(c.reasoning.join(' ')).toMatch(/does not prove/)
  })

  it('is advisory: no recommendation executes anything, and changes need approval', () => {
    expect(c.recommendations.some((r) => r.requiresApproval)).toBe(true)
    expect(c.humanReview.status).toBe('awaiting_review')
    expect(c.summary).toMatch(/not a finding of wrongdoing/)
  })

  it('does not open a case when only repeat visits exist', () => {
    const clean = buildWorld(config).world
    const copied = new Set([...truth.copiedPackageIds, ...truth.unconfirmedCopiedPackageIds])
    const keep = clean.scans.filter((s) => !copied.has(s.packageId))
    clean.scans.length = 0
    clean.scans.push(...keep)
    expect(analyze(clean)).toEqual([])
  })
})
