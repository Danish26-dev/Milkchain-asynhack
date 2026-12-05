import { concat, encodeAbiParameters, keccak256, type Hex } from 'viem'

/**
 * Package Merkle commitment. Must match the frontend verifier in src/lib/merkle.ts exactly:
 *   leaf = keccak256(keccak256(abi.encode(string packageId, string lotId)))
 *   node = keccak256(sorted(a, b)); an odd node is promoted unchanged.
 */
export const MERKLE_SCHEME = 'oz-standard-v1:keccak256(keccak256(abi.encode(string packageId,string lotId))),sorted-pairs'

export function packageLeaf(packageId: string, lotId: string): Hex {
  return keccak256(keccak256(encodeAbiParameters([{ type: 'string' }, { type: 'string' }], [packageId, lotId])))
}

export function hashPair(a: Hex, b: Hex): Hex {
  return a.toLowerCase() < b.toLowerCase() ? keccak256(concat([a, b])) : keccak256(concat([b, a]))
}

export type LotTree = { lotId: string; root: Hex; layers: Hex[][]; index: Map<string, number> }

export function buildLotTree(lotId: string, packageIds: string[]): LotTree {
  if (!packageIds.length) throw new Error(`Lot ${lotId} has no packages`)
  const leaves = packageIds.map((id) => packageLeaf(id, lotId))
  const layers: Hex[][] = [leaves]
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1]
    const next: Hex[] = []
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i])
    layers.push(next)
  }
  return { lotId, root: layers[layers.length - 1][0], layers, index: new Map(packageIds.map((id, i) => [id, i])) }
}

export function proofFor(tree: LotTree, packageId: string): { leaf: Hex; proof: Hex[]; root: Hex } | null {
  let i = tree.index.get(packageId)
  if (i === undefined) return null
  const leaf = tree.layers[0][i]
  const proof: Hex[] = []
  for (let l = 0; l < tree.layers.length - 1; l++) {
    const layer = tree.layers[l]
    const sibling = i % 2 === 0 ? i + 1 : i - 1
    if (sibling < layer.length) proof.push(layer[sibling])
    i = Math.floor(i / 2)
  }
  return { leaf, proof, root: tree.root }
}
