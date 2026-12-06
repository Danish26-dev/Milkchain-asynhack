import { isDemo } from '../../config/env'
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

/**
 * Live-mode sample IDs from the backend's deterministic Bengaluru simulation (docs/API.md
 * "Simulation"). Demo IDs such as MC-PKG-008912 do not exist there.
 */
export const LIVE_SAMPLES = [
  { id: 'MC-PKG-000002', label: 'Genuine pack, lot on-chain' },
  { id: 'MC-PKG-000003', label: 'Copied identity' },
  { id: 'MC-PKG-000250', label: 'Genuine pack, lot not yet on-chain' },
  { id: 'MC-PKG-999999', label: 'Unknown code' },
]

/** The sample identities that exist in the data source this build is using. */
export const SAMPLES = isDemo ? DEMO_SAMPLES : LIVE_SAMPLES
