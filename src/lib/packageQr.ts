import QRCode from 'qrcode'
import { env } from '../config/env'

/**
 * Package QR codes, in the same link format the backend prints (docs/API.md) and the consumer
 * scanner accepts (src/lib/qrPayload.ts): <origin>/verify/<packageId>[?t=<token>].
 *
 * The token is an HMAC that only the backend can derive, so the frontend never invents one.
 * Demo verification does not use tokens.
 */

export type QrOrigin = {
  origin: string
  /** configured: VITE_PUBLIC_APP_URL. lan: this computer's Wi-Fi address (npm run dev:phone). current: the open page. */
  source: 'configured' | 'lan' | 'current'
  /** False when the link points at localhost, which a phone cannot open. */
  phoneReachable: boolean
  /** Phone browsers only allow the in-app camera scanner on HTTPS. */
  secure: boolean
}

type Loc = Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|::1)$/i

export function isLoopback(hostname: string) {
  return LOOPBACK.test(hostname)
}

export function resolveQrOrigin(loc: Loc, configured: string | null = env.publicAppUrl, lanHost: string | null = __MC_LAN_HOST__): QrOrigin {
  if (configured) {
    const u = new URL(configured)
    return { origin: u.origin, source: 'configured', phoneReachable: !isLoopback(u.hostname), secure: u.protocol === 'https:' }
  }
  if (lanHost && isLoopback(loc.hostname)) {
    return { origin: `${loc.protocol}//${lanHost}${loc.port ? `:${loc.port}` : ''}`, source: 'lan', phoneReachable: true, secure: loc.protocol === 'https:' }
  }
  return { origin: loc.origin, source: 'current', phoneReachable: !isLoopback(loc.hostname), secure: loc.protocol === 'https:' }
}

export function verifyLink(origin: string, packageId: string, token?: string | null) {
  return `${origin.replace(/\/+$/, '')}/verify/${encodeURIComponent(packageId)}${token ? `?t=${encodeURIComponent(token)}` : ''}`
}

/**
 * QR modules as a single SVG path (one rectangle per horizontal run of dark modules).
 * Level M keeps the code less dense for scanning off a screen; the backend uses Q for print.
 */
export function qrPath(text: string, errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H' = 'M') {
  const { modules } = QRCode.create(text, { errorCorrectionLevel })
  const { size, data } = modules
  let d = ''
  for (let y = 0; y < size; y++) {
    let x = 0
    while (x < size) {
      if (!data[y * size + x]) {
        x++
        continue
      }
      const start = x
      while (x < size && data[y * size + x]) x++
      d += `M${start} ${y}h${x - start}v1h-${x - start}z`
    }
  }
  return { size, d }
}
