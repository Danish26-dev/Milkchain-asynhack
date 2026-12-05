import type { Hex } from 'viem'
import { hashPair, packageLeaf } from '../../../lib/merkle'

/**
 * DEMO ONLY. Builds Merkle trees over the synthetic lots so the demo adapter can
 * return real, verifiable proofs. In live mode trees and proofs come from
 * Omkar's backend; the frontend only verifies them.
 */
type Tree = { layers: Hex[][]; index: Map<string, number> }
const cache = new Map<string, Tree>()

function build(lotId: string, packageIds: string[]): Tree {
  const leaves = packageIds.map((id) => packageLeaf(id, lotId))
  const layers: Hex[][] = [leaves]
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1]
    const next: Hex[] = []
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i])
    layers.push(next)
  }
  return { layers, index: new Map(packageIds.map((id, i) => [id, i])) }
}

export function demoProof(lotId: string, packageIds: () => string[], packageId: string) {
  let tree = cache.get(lotId)
  if (!tree) {
    tree = build(lotId, packageIds())
    cache.set(lotId, tree)
  }
  let i = tree.index.get(packageId)
  if (i === undefined) return null
  const leaf = tree.layers[0][i]
  const proof: Hex[] = []
  for (let l = 0; l < tree.layers.length - 1; l++) {
    const layer = tree.layers[l]
    const sib = i % 2 === 0 ? i + 1 : i - 1
    if (sib < layer.length) proof.push(layer[sib])
    i = Math.floor(i / 2)
  }
  return { leaf, proof, root: tree.layers[tree.layers.length - 1][0] }
}
