import { describe, expect, it } from 'vitest'
import { assessScans, distanceKm, type DemoScan } from './scanAnalysis'

const INDIRANAGAR = { lat: 12.9784, lng: 77.6408, area: 'Indiranagar' }
const WHITEFIELD = { lat: 12.9698, lng: 77.75, area: 'Whitefield' }
const NEAR_INDIRANAGAR = { lat: 12.9791, lng: 77.6418, area: 'Indiranagar' }
const scan = (id: string, deviceId: string, location: DemoScan['location'], at: string): DemoScan => ({ id, packageId: 'MC-PKG-008912', deviceId, location, at, onRecordedRoute: false })

describe('demo duplicate-identity analysis', () => {
  it('measures distance', () => {
    expect(distanceKm(INDIRANAGAR, WHITEFIELD)).toBeGreaterThan(11)
    expect(distanceKm(INDIRANAGAR, WHITEFIELD)).toBeLessThan(13)
  })

  it('first scan is normal', () => {
    const r = assessScans('MC-PKG-008912', [scan('a', 'dev-A', INDIRANAGAR, '2026-12-05T18:00:00+05:30')])
    expect(r).toMatchObject({ kind: 'first_scan', assessment: 'normal', distinctDevices: 1 })
  })

  it('same device scanning again is a repeat visit, not a duplicate, even far away', () => {
    const r = assessScans('MC-PKG-008912', [scan('a', 'dev-A', INDIRANAGAR, '2026-12-05T18:00:00+05:30'), scan('b', 'dev-A', WHITEFIELD, '2026-12-05T18:05:00+05:30')])
    expect(r).toMatchObject({ kind: 'repeat_visit', assessment: 'normal', distinctDevices: 1 })
  })

  it('different device far away within minutes is a potential duplicate', () => {
    const r = assessScans('MC-PKG-008912', [scan('a', 'dev-A', INDIRANAGAR, '2026-12-05T18:00:00+05:30'), scan('b', 'dev-B', WHITEFIELD, '2026-12-05T18:08:00+05:30')])
    expect(r.assessment).toBe('suspicious')
    expect(r.kind).toBe('separate_package')
    expect(r.comparison).toMatchObject({ fromArea: 'Indiranagar', toArea: 'Whitefield', minutesApart: 8 })
    expect(r.comparison!.distanceKm).toBeGreaterThan(5)
    expect(r.explanation).toContain('not proof')
  })

  it('different device nearby is only watched', () => {
    const r = assessScans('x', [scan('a', 'dev-A', INDIRANAGAR, '2026-12-05T18:00:00+05:30'), scan('b', 'dev-B', NEAR_INDIRANAGAR, '2026-12-05T18:02:00+05:30')])
    expect(r).toMatchObject({ kind: 'separate_package', assessment: 'watch' })
  })
})
