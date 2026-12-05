import { concat, encodeAbiParameters, keccak256, type Hex } from 'viem'

/**
 * Client-side Merkle inclusion-proof verification.
 *
 * PROPOSED scheme (to be confirmed with Omkar, see docs/FRONTEND_INTEGRATION.md):
 * OpenZeppelin StandardMerkleTree conventions —
 *   leaf = keccak256(keccak256(abi.encode(string packageId, string lotId)))
 *   node = keccak256(sorted(a, b))
 * Verifying here means the consumer's device checks the proof itself instead
 * of trusting a "verified" flag from the server.
 */
export const MERKLE_SCHEME = 'oz-standard-v1:keccak256(keccak256(abi.encode(string packageId,string lotId))),sorted-pairs'

export function packageLeaf(packageId: string, lotId: string): Hex {
  return keccak256(keccak256(encodeAbiParameters([{ type: 'string' }, { type: 'string' }], [packageId, lotId])))
}

export function hashPair(a: Hex, b: Hex): Hex {
  return a.toLowerCase() < b.toLowerCase() ? keccak256(concat([a, b])) : keccak256(concat([b, a]))
}

export function computeRoot(leaf: Hex, proof: readonly Hex[]): Hex {
  return proof.reduce<Hex>((acc, sibling) => hashPair(acc, sibling), leaf)
}

export type ProofCheck =
  | { ok: true; computedRoot: Hex }
  | { ok: false; reason: 'scheme_unsupported' | 'leaf_mismatch' | 'root_mismatch'; computedRoot?: Hex }

/** Verifies that `packageId` in `lotId` is included under `root` using `proof`. */
export function verifyPackageProof(input: { scheme: string; packageId: string; lotId: string; leaf: Hex; proof: readonly Hex[]; root: Hex }): ProofCheck {
  if (input.scheme !== MERKLE_SCHEME) return { ok: false, reason: 'scheme_unsupported' }
  const expectedLeaf = packageLeaf(input.packageId, input.lotId)
  if (expectedLeaf.toLowerCase() !== input.leaf.toLowerCase()) return { ok: false, reason: 'leaf_mismatch' }
  const computedRoot = computeRoot(expectedLeaf, input.proof)
  return computedRoot.toLowerCase() === input.root.toLowerCase() ? { ok: true, computedRoot } : { ok: false, reason: 'root_mismatch', computedRoot }
}
