import { describe, expect, it } from 'vitest'
import { keccak256, toHex, type Hex } from 'viem'
import { demoProof } from '../services/api/demo/merkleTree'
import { computeRoot, MERKLE_SCHEME, packageLeaf, verifyPackageProof } from './merkle'

const LOT = 'TEST-LOT'
const ids = Array.from({ length: 37 }, (_, i) => `MC-PKG-${String(i + 1).padStart(6, '0')}`)

describe('merkle inclusion proofs', () => {
  it('verifies every leaf of an odd-sized tree', () => {
    for (const id of ids) {
      const p = demoProof(LOT, () => ids, id)!
      expect(verifyPackageProof({ scheme: MERKLE_SCHEME, packageId: id, lotId: LOT, ...p })).toEqual({ ok: true, computedRoot: p.root })
    }
  })

  it('rejects a proof presented for a different package', () => {
    const p = demoProof(LOT, () => ids, ids[3])!
    const r = verifyPackageProof({ scheme: MERKLE_SCHEME, packageId: ids[4], lotId: LOT, ...p })
    expect(r).toMatchObject({ ok: false, reason: 'leaf_mismatch' })
  })

  it('rejects a tampered sibling', () => {
    const p = demoProof(LOT, () => ids, ids[10])!
    const tampered = [...p.proof] as Hex[]
    tampered[1] = keccak256(toHex('tampered'))
    expect(verifyPackageProof({ scheme: MERKLE_SCHEME, packageId: ids[10], lotId: LOT, leaf: p.leaf, proof: tampered, root: p.root })).toMatchObject({ ok: false, reason: 'root_mismatch' })
  })

  it('rejects a proof against another lot root', () => {
    const other = demoProof('OTHER-LOT', () => ids, ids[0])!
    const p = demoProof(LOT, () => ids, ids[0])!
    expect(verifyPackageProof({ scheme: MERKLE_SCHEME, packageId: ids[0], lotId: LOT, leaf: p.leaf, proof: p.proof, root: other.root }).ok).toBe(false)
  })

  it('refuses unknown proof schemes instead of guessing', () => {
    const p = demoProof(LOT, () => ids, ids[0])!
    expect(verifyPackageProof({ scheme: 'sha256-v0', packageId: ids[0], lotId: LOT, ...p })).toMatchObject({ ok: false, reason: 'scheme_unsupported' })
  })

  it('binds the leaf to both package and lot', () => {
    expect(packageLeaf('MC-PKG-000001', 'A')).not.toBe(packageLeaf('MC-PKG-000001', 'B'))
    expect(computeRoot(packageLeaf('x', 'y'), [])).toBe(packageLeaf('x', 'y'))
  })
})
