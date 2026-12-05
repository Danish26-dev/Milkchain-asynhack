/**
 * Parses what a QR code (or a person) gives us into a package ID.
 * Accepted:
 *   - a bare ID:            MC-PKG-008912
 *   - a Milk Chain link:    https://<any-host>/verify/MC-PKG-008912?t=<token>
 * Anything else is rejected rather than guessed at.
 */
export const PACKAGE_ID_RE = /^MC-PKG-\d{6}$/

export type ParsedPayload = { ok: true; packageId: string; token: string | null } | { ok: false; reason: 'empty' | 'not_milkchain' | 'bad_format' }

export function normalisePackageId(input: string) {
  return input.trim().toUpperCase().replace(/\s+/g, '').replace(/^MCPKG-?/, 'MC-PKG-').replace(/^MC-PKG(\d)/, 'MC-PKG-$1')
}

export function parseQrPayload(raw: string): ParsedPayload {
  const text = raw.trim()
  if (!text) return { ok: false, reason: 'empty' }

  if (/^https?:\/\//i.test(text)) {
    let url: URL
    try {
      url = new URL(text)
    } catch {
      return { ok: false, reason: 'not_milkchain' }
    }
    const m = url.pathname.match(/\/verify\/([^/]+)\/?$/)
    if (!m) return { ok: false, reason: 'not_milkchain' }
    const id = normalisePackageId(decodeURIComponent(m[1]))
    if (!PACKAGE_ID_RE.test(id)) return { ok: false, reason: 'bad_format' }
    return { ok: true, packageId: id, token: url.searchParams.get('t') }
  }

  const id = normalisePackageId(text)
  if (PACKAGE_ID_RE.test(id)) return { ok: true, packageId: id, token: null }
  return { ok: false, reason: /^MC/i.test(text) ? 'bad_format' : 'not_milkchain' }
}
