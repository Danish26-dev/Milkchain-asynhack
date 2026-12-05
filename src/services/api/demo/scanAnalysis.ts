import type { ScanAssessment, ScanEvent } from '../schemas'

/**
 * DEMO ONLY. A deterministic stand-in for the backend's duplicate-identity analysis,
 * used by the labelled counterfeit simulation. Real detection is Omkar's responsibility.
 *
 * Rules:
 * - Scans from the same device are repeat visits of one physical package, never duplicates.
 * - Scans from different devices are separate physical-package events. Two of them are
 *   suspicious when they are more than MIN_DISTANCE_KM apart, matching the backend rule in
 *   docs/API.md ("separate devices verify it more than 5 km apart"). The implied speed is
 *   reported for context only.
 */
export type DemoScan = ScanEvent & { deviceId: string }

export const MIN_DISTANCE_KM = 5

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function assessScans(packageId: string, scans: DemoScan[]): ScanAssessment {
  const sorted = [...scans].sort((a, b) => a.at.localeCompare(b.at))
  const latest = sorted[sorted.length - 1]
  const devices = [...new Set(sorted.map((s) => s.deviceId))]
  const base = { packageId, scanId: latest.id, distinctDevices: devices.length, scans: sorted, provenance: 'demo' as const }

  if (sorted.length === 1) {
    return { ...base, kind: 'first_scan', assessment: 'normal', title: 'First verification of this package', explanation: 'No other scans of this identity are recorded.', comparison: null }
  }

  const earlierOtherDevice = sorted.filter((s) => s.deviceId !== latest.deviceId && s.at <= latest.at)
  if (!earlierOtherDevice.length) {
    return {
      ...base,
      kind: 'repeat_visit',
      assessment: 'normal',
      title: 'Repeat visit from the same device',
      explanation: 'The same phone checked this package again. That is one physical package being re-checked, so it is not counted as a duplicate.',
      comparison: null,
    }
  }

  // compare with the most recent scan from another device
  const prev = earlierOtherDevice[earlierOtherDevice.length - 1]
  const km = distanceKm(prev.location, latest.location)
  const minutes = Math.max(1, (new Date(latest.at).getTime() - new Date(prev.at).getTime()) / 60000)
  const speed = km / (minutes / 60)
  const comparison = { fromArea: prev.location.area, toArea: latest.location.area, distanceKm: +km.toFixed(1), minutesApart: Math.round(minutes), impliedSpeedKmh: Math.round(speed) }

  if (km > MIN_DISTANCE_KM) {
    return {
      ...base,
      kind: 'separate_package',
      assessment: 'suspicious',
      title: 'Potential duplicate package identity',
      explanation: `Two different devices verified this identity ${comparison.distanceKm} km apart, ${comparison.minutesApart} minutes between scans. Separate devices this far apart suggest more than one physical package carries the same identity, so this pattern is flagged for investigation. It is a lead, not proof of counterfeiting.`,
      comparison,
    }
  }
  return {
    ...base,
    kind: 'separate_package',
    assessment: 'watch',
    title: 'Scanned by another device',
    explanation: `A different device verified this identity ${comparison.distanceKm} km away. That is close enough to be the same package, for example after it changed hands, so it is watched but not flagged.`,
    comparison,
  }
}
