import QRCode from 'qrcode'
import { qrLink } from './tokens.ts'

/**
 * Renders a package's QR code. The encoded link contains the secret token, so this must only be
 * exposed to the processor or an administrator (printing), never to the public.
 *
 * Error correction level Q survives some print damage; the colours follow the Milk Chain brand
 * (deep navy modules on warm beige) while staying high-contrast enough for scanners.
 */
export const BRAND = { navy: '#101C36', beige: '#EDECE6' } as const

export async function packageQrSvg(appUrl: string, secret: string, packageId: string): Promise<string> {
  return QRCode.toString(qrLink(appUrl, secret, packageId), {
    type: 'svg',
    errorCorrectionLevel: 'Q',
    margin: 2,
    color: { dark: BRAND.navy, light: BRAND.beige },
  })
}
