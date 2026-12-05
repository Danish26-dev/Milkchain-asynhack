import type { VerificationStatus } from '../../services/api/schemas'

export type StatusLevel = 'green' | 'yellow' | 'red'

export const STATUS: Record<VerificationStatus, { level: StatusLevel; title: string; short: string }> = {
  verified: { level: 'green', title: 'Verified package identity', short: 'Verified' },
  suspicious: { level: 'yellow', title: 'Suspicious identity or inconsistent history', short: 'Suspicious' },
  revoked: { level: 'red', title: 'Revoked identity', short: 'Revoked' },
  invalid: { level: 'red', title: 'Invalid identity', short: 'Invalid' },
  unknown: { level: 'red', title: 'Unknown identity', short: 'Unknown' },
}

export const LEVEL_TONE = { green: 'green', yellow: 'yellow', red: 'red' } as const

/** Demo-mode sample IDs, so anyone can try each outcome without a physical pack. */
export const DEMO_SAMPLES = [
  { id: 'MC-PKG-008912', label: 'Verified pack' },
  { id: 'MC-PKG-004417', label: 'Copied QR' },
  { id: 'MC-PKG-013377', label: 'Revoked identity' },
  { id: 'MC-PKG-999999', label: 'Unknown code' },
]
