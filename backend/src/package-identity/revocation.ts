import type { PackageIdentity } from '../domain/types.ts'
import type { World } from '../store/world.ts'

export class RevocationError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'already_revoked') {
    super(message)
  }
}

/**
 * Revokes a package identity. Verification then reports `revoked` with the recorded reason,
 * whatever the scan history says. Revocation is one-way: an identity is never re-activated,
 * because a copied QR could otherwise be "restored" by anyone able to call this.
 * Callers must already have checked the caller's role (officer or administrator).
 */
export function revokePackage(world: World, packageId: string, reason: string, actor: string, at: Date = new Date()): PackageIdentity {
  const pkg = world.packages.get(packageId)
  if (!pkg) throw new RevocationError(`Unknown package ${packageId}`, 'not_found')
  if (pkg.status === 'revoked') throw new RevocationError(`${packageId} is already revoked`, 'already_revoked')
  pkg.status = 'revoked'
  pkg.revokedAt = at.toISOString()
  pkg.revokedReason = reason
  world.log({
    type: 'supply_chain_event',
    title: `Package identity ${packageId} revoked`,
    at: pkg.revokedAt,
    actor,
    ensName: null,
    // The free-text reason may be shown publicly, so it is kept short and non-personal by the route's validation.
    details: { packageId, lotId: pkg.lotId, reason },
  })
  return pkg
}
