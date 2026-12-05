import { describe, expect, it } from 'vitest'
import { loadConfig } from '../config.ts'
import { buildWorld } from './scenario.ts'
import { assessAll, assessPackage } from '../detection/duplicates.ts'
import { PolicyError } from '../agents/roles.ts'
import { buildLotTree, proofFor, packageLeaf, hashPair } from '../package-identity/merkle.ts'
import { recordScan } from '../package-identity/scans.ts'
import { deriveToken } from '../package-identity/tokens.ts'

const config = loadConfig({ NODE_ENV: 'test' })
const { world, truth } = buildWorld(config)

describe('simulation', () => {
  it('creates the participant counts required by the brief', () => {
    const count = (role: string) => [...world.participants.values()].filter((p) => p.role === role).length
    expect(count('farmer')).toBe(6)
    expect(count('collection_centre')).toBe(2)
    expect(count('processor')).toBe(1)
    expect(count('distributor')).toBe(3)
    expect(count('retailer')).toBe(12)
  })

  it('is deterministic: two builds produce identical worlds', () => {
    const b = buildWorld(config).world
    expect(JSON.stringify([...b.scans])).toBe(JSON.stringify([...world.scans]))
    expect(JSON.stringify([...b.complaints])).toBe(JSON.stringify([...world.complaints]))
    expect([...b.lots.values()].map((l) => l.merkleRoot)).toEqual([...world.lots.values()].map((l) => l.merkleRoot))
  })

  it('rejects the batch that failed simulated testing and never uses it in a lot', () => {
    expect(world.batches.get('MB-BLR-2026-003')?.status).toBe('rejected')
    const used = [...world.lots.values()].flatMap((l) => l.inputBatchIds)
    expect(used).not.toContain('MB-BLR-2026-003')
  })

  it('labels laboratory evidence as simulated', () => {
    for (const t of world.tests.values()) {
      expect(t.simulated).toBe(true)
      expect(t.lab).toMatch(/Simulated/)
    }
  })

  it('links every package to a carton and every lot to its identities', () => {
    for (const lot of world.lots.values()) {
      const pkgs = [...world.packages.values()].filter((p) => p.lotId === lot.id)
      expect(pkgs.length).toBe(lot.packageCount)
      expect(pkgs.every((p) => world.cartons.get(p.cartonId)!.packageIds.includes(p.id))).toBe(true)
      expect(pkgs.every((p) => p.status === 'active')).toBe(true)
    }
  })

  it('enforces role permissions on simulation agents', () => {
    expect(() => world.act('DIST-014', 'modify_test_evidence', () => 1)).toThrow(PolicyError)
    expect(() => world.act('RTL-0231', 'register_lot', () => 1)).toThrow(PolicyError)
    expect(world.act('PROC-01', 'register_lot', () => 1)).toBe(1)
  })
})

describe('merkle commitments', () => {
  it('produces proofs that recompute to the lot root', () => {
    for (const lot of world.lots.values()) {
      const tree = world.trees.get(lot.id)!
      for (const id of [...world.packages.keys()].filter((k) => world.packages.get(k)!.lotId === lot.id).filter((_, i) => i % 17 === 0)) {
        const p = proofFor(tree, id)!
        const root = p.proof.reduce((acc, sib) => hashPair(acc, sib), packageLeaf(id, lot.id))
        expect(root).toBe(tree.root)
      }
    }
  })

  it('handles odd-sized lots by promoting the unpaired node', () => {
    const ids = ['MC-PKG-000001', 'MC-PKG-000002', 'MC-PKG-000003']
    const t = buildLotTree('LOT-X', ids)
    const p = proofFor(t, 'MC-PKG-000003')!
    expect(p.proof.reduce((a, s) => hashPair(a, s), p.leaf)).toBe(t.root)
  })
})

describe('duplicate detection', () => {
  const all = assessAll(world)

  it('does not flag a repeat page visit', () => {
    const a = assessPackage(world, truth.repeatVisitPackageId)
    expect(a.assessment).toBe('normal')
    expect(a.physicalVerifications).toBe(1)
    expect(a.revisits).toBe(3)
  })

  it('does not flag two family members at the same home', () => {
    const a = assessPackage(world, truth.familyScanPackageId)
    expect(a.assessment).toBe('normal')
    expect(a.physicalVerifications).toBe(2)
  })

  it('flags every copied package whose original was also scanned, and only those as suspicious', () => {
    const suspicious = [...all.values()].filter((a) => a.assessment === 'suspicious').map((a) => a.packageId).sort()
    expect(suspicious).toEqual([...truth.copiedPackageIds].sort())
  })

  it('puts copies that were only seen at the counterfeit site on watch, not suspicious', () => {
    for (const id of truth.unconfirmedCopiedPackageIds) expect(all.get(id)?.assessment).toBe('watch')
  })

  it('leaves genuine packages normal', () => {
    const planted = new Set([...truth.copiedPackageIds, ...truth.unconfirmedCopiedPackageIds])
    const bad = [...all.values()].filter((a) => !planted.has(a.packageId) && a.assessment !== 'normal')
    expect(bad).toEqual([])
  })

  it('ignores scans carrying an invalid token', () => {
    const id = 'MC-PKG-000200'
    const before = assessPackage(world, id).physicalVerifications
    recordScan(world, { packageId: id, sessionId: 'guesser', token: 'wrong-token-value-xx', location: { lat: 12.9, lng: 77.6 } })
    expect(assessPackage(world, id).physicalVerifications).toBe(before)
    recordScan(world, { packageId: id, sessionId: 'real-user', token: deriveToken(config.QR_TOKEN_SECRET, id), location: { lat: 12.9, lng: 77.6 } })
    expect(assessPackage(world, id).physicalVerifications).toBe(before + 1)
  })
})
