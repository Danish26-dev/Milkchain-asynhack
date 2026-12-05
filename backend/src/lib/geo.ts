import type { GeoPoint } from '../domain/types.ts'

const R_KM = 6371.0088

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Nearest participant-like point within maxKm, or null. */
export function nearest<T extends { location: GeoPoint }>(point: { lat: number; lng: number }, items: T[], maxKm: number): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null
  for (const item of items) {
    const km = haversineKm(point, item.location)
    if (km <= maxKm && (!best || km < best.km)) best = { item, km }
  }
  return best
}

/** Rounded for display and stable JSON. */
export const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp
