import { describe, expect, it } from 'vitest'
import { getScanSessionId } from './scanSession'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('scan session id', () => {
  it('is 8-100 safe characters, as POST /scans requires', () => {
    const id = getScanSessionId(memory())
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,100}$/)
  })

  it('is reused for the same browser so repeat visits are one device', () => {
    const s = memory()
    expect(getScanSessionId(s)).toBe(getScanSessionId(s))
  })

  it('differs between browsers', () => {
    expect(getScanSessionId(memory())).not.toBe(getScanSessionId(memory()))
  })

  it('replaces a corrupted stored value', () => {
    const s = memory()
    s.setItem('mc-scan-session-v1', 'x')
    const id = getScanSessionId(s)
    expect(id).not.toBe('x')
    expect(getScanSessionId(s)).toBe(id)
  })

  it('still returns a valid id when storage throws', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(getScanSessionId(broken)).toMatch(/^[A-Za-z0-9_-]{8,100}$/)
  })
})
