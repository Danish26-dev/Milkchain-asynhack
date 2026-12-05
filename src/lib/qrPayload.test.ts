import { describe, expect, it } from 'vitest'
import { parseQrPayload } from './qrPayload'

describe('parseQrPayload', () => {
  it.each([
    ['MC-PKG-008912', 'MC-PKG-008912', null],
    ['  mc-pkg-008912 ', 'MC-PKG-008912', null],
    ['MCPKG008912', 'MC-PKG-008912', null],
    ['https://milkchain.example/verify/MC-PKG-004417?t=abc123', 'MC-PKG-004417', 'abc123'],
    ['http://localhost:5173/verify/mc-pkg-000001/', 'MC-PKG-000001', null],
  ])('accepts %s', (raw, id, token) => {
    expect(parseQrPayload(raw)).toEqual({ ok: true, packageId: id, token })
  })

  it.each([
    ['', 'empty'],
    ['https://example.com/product/123', 'not_milkchain'],
    ['WIFI:S:home;T:WPA;P:secret;;', 'not_milkchain'],
    ['MC-PKG-12', 'bad_format'],
    ['https://milkchain.example/verify/not-an-id', 'bad_format'],
    // URL normalises the path to /verify/admin, which is then rejected as a bad ID
    ['https://milkchain.example/verify/MC-PKG-008912/../admin', 'bad_format'],
  ])('rejects %s', (raw, reason) => {
    expect(parseQrPayload(raw)).toEqual({ ok: false, reason })
  })
})
