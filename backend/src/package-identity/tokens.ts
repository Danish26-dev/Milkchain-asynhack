import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * QR verification tokens.
 *
 * token = base64url(HMAC-SHA256(secret, packageId)) truncated to 22 chars (132 bits).
 * Tokens are derived, never stored, so a database leak does not reveal them, and
 * the same secret reproduces the same QR codes after a simulation reset.
 *
 * A token proves the QR was issued by Milk Chain. It does NOT prove the package is
 * physically genuine: a copied QR carries a valid token. Counterfeit detection comes
 * from scan analysis (src/detection), not from the token.
 */
export function deriveToken(secret: string, packageId: string): string {
  return createHmac('sha256', secret).update(`mc-pkg-token:v1:${packageId}`).digest('base64url').slice(0, 22)
}

export function tokenMatches(secret: string, packageId: string, presented: string | null | undefined): boolean {
  if (!presented) return false
  const expected = Buffer.from(deriveToken(secret, packageId))
  const got = Buffer.from(presented)
  return expected.length === got.length && timingSafeEqual(expected, got)
}

/** Anonymous client session identifiers are stored only as a salted hash. */
export function hashSession(secret: string, sessionId: string): string {
  return createHmac('sha256', secret).update(`mc-session:v1:${sessionId}`).digest('hex').slice(0, 16)
}

export const sha256Hex = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

export function qrLink(appUrl: string, secret: string, packageId: string): string {
  return `${appUrl.replace(/\/$/, '')}/verify/${packageId}?t=${deriveToken(secret, packageId)}`
}
