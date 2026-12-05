import QRCode from 'qrcode'
import { describe, expect, it } from 'vitest'
import { qrPath, resolveQrOrigin, verifyLink } from './packageQr'
import { parseQrPayload } from './qrPayload'

const loc = (href: string) => {
  const u = new URL(href)
  return { protocol: u.protocol, hostname: u.hostname, port: u.port, origin: u.origin }
}

describe('package QR links', () => {
  it('round-trips through the consumer scanner parser', () => {
    const link = verifyLink('https://192.168.1.20:5173/', 'MC-PKG-008912')
    expect(link).toBe('https://192.168.1.20:5173/verify/MC-PKG-008912')
    expect(parseQrPayload(link)).toEqual({ ok: true, packageId: 'MC-PKG-008912', token: null })
    expect(parseQrPayload(verifyLink('https://milkchain.example', 'MC-PKG-004417', 'abc_123-XYZ'))).toEqual({ ok: true, packageId: 'MC-PKG-004417', token: 'abc_123-XYZ' })
  })

  it('uses the configured public URL first', () => {
    expect(resolveQrOrigin(loc('http://localhost:5173/app'), 'https://milkchain.example/', '192.168.1.20')).toEqual({ origin: 'https://milkchain.example', source: 'configured', phoneReachable: true, secure: true })
  })

  it('swaps localhost for the LAN address in phone mode, keeping protocol and port', () => {
    expect(resolveQrOrigin(loc('https://localhost:5173/app/packages'), null, '192.168.1.20')).toEqual({ origin: 'https://192.168.1.20:5173', source: 'lan', phoneReachable: true, secure: true })
  })

  it('flags localhost as unreachable from a phone when no LAN address is known', () => {
    expect(resolveQrOrigin(loc('http://localhost:5173/'), null, null)).toMatchObject({ origin: 'http://localhost:5173', source: 'current', phoneReachable: false, secure: false })
    expect(resolveQrOrigin(loc('http://127.0.0.1:4173/'), null, null).phoneReachable).toBe(false)
  })

  it('keeps a non-loopback origin as is', () => {
    expect(resolveQrOrigin(loc('https://192.168.1.20:5173/'), null, '192.168.1.20')).toEqual({ origin: 'https://192.168.1.20:5173', source: 'current', phoneReachable: true, secure: true })
  })

  it('draws exactly the modules of the encoded QR', () => {
    const text = 'https://192.168.1.20:5173/verify/MC-PKG-008912'
    const { size, d } = qrPath(text)
    const ref = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules
    expect(size).toBe(ref.size)
    // rebuild the matrix from the path's horizontal runs
    const got = new Uint8Array(size * size)
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +w; i++) got[+y * size + +x + i] = 1
    expect([...got]).toEqual([...ref.data].map((v) => (v ? 1 : 0)))
  })
})
