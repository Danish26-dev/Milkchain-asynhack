import type { GeoPoint, ScanRecord } from '../domain/types.ts'
import type { World } from '../store/world.ts'
import { haversineKm, round } from '../lib/geo.ts'

/**
 * Duplicate-identity detection.
 *
 * Key rule from the brief: a repeat page visit is NOT a duplicate. Scans are grouped by the
 * anonymous device session; each session is ONE physical verification no matter how many
 * times it reopened the page. Only separate sessions at physically separate places count.
 */
export const THRESHOLDS = {
  /** Sessions farther apart than this are treated as different places (GPS error, walking home). */
  distinctLocationKm: 5,
  /** A session this far from the carton's recorded retailer is "off the recorded route". */
  offRouteKm: 10,
  /** Many different devices on one single-unit package is unusual even in one place. */
  manySessions: 4,
  /** Faster than this between two sessions cannot be one package physically moving. */
  impossibleSpeedKmh: 100,
} as const

export type Session = {
  sessionHash: string
  firstAt: string
  lastAt: string
  visits: number
  location: GeoPoint | null
  scanIds: string[]
}

export type Assessment = 'normal' | 'watch' | 'suspicious'

export type PackageAssessment = {
  packageId: string
  assessment: Assessment
  totalScanEvents: number
  /** Distinct device sessions = physical verifications. */
  physicalVerifications: number
  /** Extra page opens by the same session. Never a risk signal. */
  revisits: number
  distinctLocations: number
  maxSeparationKm: number | null
  impossibleTravel: boolean
  recordedRetailerId: string | null
  offRouteSessions: Session[]
  /** Sessions in the cluster that does NOT contain the recorded retailer, i.e. the suspected copy site. */
  anomalousScanIds: string[]
  reasons: string[]
  /** Plain-language text safe to show to a consumer. */
  consumerExplanation: string
}

export function groupSessions(scans: ScanRecord[]): Session[] {
  const bySession = new Map<string, ScanRecord[]>()
  for (const s of [...scans].sort((a, b) => a.at.localeCompare(b.at))) {
    // Scans with an invalid token are probes/guesses: recorded, but never a verification.
    if (!s.tokenValid) continue
    ;(bySession.get(s.sessionHash) ?? bySession.set(s.sessionHash, []).get(s.sessionHash)!).push(s)
  }
  return [...bySession.entries()]
    .map(([sessionHash, list]) => ({
      sessionHash,
      firstAt: list[0].at,
      lastAt: list[list.length - 1].at,
      visits: list.length,
      location: list.find((x) => x.location)?.location ?? null,
      scanIds: list.map((x) => x.id),
    }))
    .sort((a, b) => a.firstAt.localeCompare(b.firstAt))
}

export function recordedRetailerFor(world: World, packageId: string): string | null {
  const pkg = world.packages.get(packageId)
  if (!pkg) return null
  const holder = world.participants.get(world.cartons.get(pkg.cartonId)?.custodianId ?? '')
  return holder?.role === 'retailer' ? holder.id : null
}

/** Greedy clustering of located sessions into places. */
function clusterByPlace(sessions: Session[]): Session[][] {
  const clusters: Session[][] = []
  for (const s of sessions) {
    if (!s.location) continue
    const home = clusters.find((c) => haversineKm(c[0].location!, s.location!) <= THRESHOLDS.distinctLocationKm)
    if (home) home.push(s)
    else clusters.push([s])
  }
  return clusters
}

export function assessPackage(world: World, packageId: string): PackageAssessment {
  const scans = world.scans.filter((s) => s.packageId === packageId)
  const sessions = groupSessions(scans)
  const retailerId = recordedRetailerFor(world, packageId)
  const retailer = retailerId ? world.participant(retailerId) : null
  const clusters = clusterByPlace(sessions)
  const reasons: string[] = []

  // Largest separation between any two located sessions.
  let maxSep: number | null = null
  let impossible = false
  const located = sessions.filter((s) => s.location)
  for (let i = 0; i < located.length; i++) {
    for (let j = i + 1; j < located.length; j++) {
      const km = haversineKm(located[i].location!, located[j].location!)
      if (maxSep === null || km > maxSep) maxSep = km
      const hours = Math.abs(Date.parse(located[j].firstAt) - Date.parse(located[i].firstAt)) / 3_600_000
      if (km > THRESHOLDS.distinctLocationKm && hours > 0 && km / hours > THRESHOLDS.impossibleSpeedKmh) impossible = true
    }
  }

  const offRoute = retailer ? located.filter((s) => haversineKm(s.location!, retailer.location) > THRESHOLDS.offRouteKm) : []

  // The "anomalous" cluster is any place that is not where the recorded retailer is.
  const anomalousScanIds = retailer
    ? clusters.filter((c) => haversineKm(c[0].location!, retailer.location) > THRESHOLDS.distinctLocationKm).flatMap((c) => c.flatMap((s) => s.scanIds))
    : clusters.slice(1).flatMap((c) => c.flatMap((s) => s.scanIds))

  let assessment: Assessment = 'normal'
  if (clusters.length >= 2) {
    assessment = 'suspicious'
    reasons.push(`Separate devices verified this single package in ${clusters.length} different places${maxSep !== null ? ` (up to ${round(maxSep)} km apart)` : ''}.`)
  }
  if (offRoute.length >= 2) {
    assessment = 'suspicious'
    reasons.push(`${offRoute.length} separate devices verified it more than ${THRESHOLDS.offRouteKm} km from its recorded retailer (${retailer!.name}, ${retailer!.location.area}).`)
  } else if (offRoute.length === 1 && assessment !== 'suspicious') {
    assessment = 'watch'
    reasons.push(`A device verified it ${round(haversineKm(offRoute[0].location!, retailer!.location))} km from its recorded retailer (${retailer!.name}, ${retailer!.location.area}).`)
  }
  if (impossible) reasons.push(`The distance between verifications was too large for the time elapsed to be one package moving normally.`)
  if (assessment === 'normal' && sessions.length >= THRESHOLDS.manySessions) {
    assessment = 'watch'
    reasons.push(`${sessions.length} different devices verified one package, which is unusual.`)
  }

  const revisits = sessions.reduce((n, s) => n + s.visits - 1, 0)
  const consumerExplanation =
    assessment === 'suspicious'
      ? 'This package identity has been verified at different places by different devices. A genuine package is a single physical item, so this QR code may have been copied. Please report where you bought it.'
      : assessment === 'watch'
        ? 'This package identity shows an unusual verification pattern. It may be fine, but you can report where you bought it.'
        : sessions.length === 0
          ? 'No verification activity has been recorded for this package yet.'
          : revisits > 0
            ? 'This package has been checked more than once from the same device. Reopening the page is normal and does not affect its status.'
            : 'Verification activity for this package looks normal.'

  return {
    packageId,
    assessment,
    totalScanEvents: scans.length,
    physicalVerifications: sessions.length,
    revisits,
    distinctLocations: clusters.length,
    maxSeparationKm: maxSep === null ? null : round(maxSep, 2),
    impossibleTravel: impossible,
    recordedRetailerId: retailerId,
    offRouteSessions: offRoute,
    anomalousScanIds,
    reasons,
    consumerExplanation,
  }
}

export function assessAll(world: World): Map<string, PackageAssessment> {
  const ids = new Set(world.scans.map((s) => s.packageId))
  return new Map([...ids].sort().map((id) => [id, assessPackage(world, id)]))
}
