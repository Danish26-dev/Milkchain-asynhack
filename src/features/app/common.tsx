import { useMemo, type ReactNode } from 'react'
import { Badge, type Tone } from '../../components/ui'
import { isDemo } from '../../config/env'
import { titleCase } from '../../lib/format'
import type { Participant, RiskLevel } from '../../services/api/schemas'
import { useParticipants } from '../../services/queries'

/** Participant lookup used to turn IDs into names across tables. */
export function useParticipantIndex() {
  const q = useParticipants({ pageSize: 500 })
  const map = useMemo(() => new Map((q.data?.items ?? []).map((p) => [p.id, p])), [q.data])
  return { map, name: (id: string | null | undefined) => (id ? map.get(id)?.name ?? id : '—'), list: q.data?.items ?? ([] as Participant[]), query: q }
}

const RISK_TONE: Record<RiskLevel, Tone> = { high: 'red', medium: 'yellow', low: 'blue', none: 'neutral' }

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  return (
    <Badge tone={RISK_TONE[risk]} dot={risk !== 'none'}>
      {risk === 'none' ? 'No signals' : risk}
    </Badge>
  )
}

const STATUS_TONE: Record<string, Tone> = {
  open: 'yellow',
  under_review: 'blue',
  resolved: 'green',
  received: 'green',
  in_transit: 'blue',
  discrepancy: 'red',
  accepted: 'green',
  rejected: 'red',
  tested: 'blue',
  collected: 'neutral',
  transferred: 'blue',
  pending: 'yellow',
  approved: 'green',
  executed: 'green',
  failed: 'red',
  confirmed: 'green',
  recorded: 'neutral',
  rejected_by_policy: 'red',
  reverted: 'red',
  awaiting_review: 'yellow',
  in_review: 'blue',
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? 'neutral'} dot>
      {titleCase(status)}
    </Badge>
  )
}

/**
 * A write action the UI is ready for but the backend has not published.
 * Rendered disabled with the exact endpoint it waits for, instead of faking success.
 */
export function PendingAction({ label, endpoint }: { label: string; endpoint: string }) {
  return (
    <span className="pending-action">
      <button className="ibtn" disabled aria-describedby={undefined} title={`Waiting for backend endpoint ${endpoint}`}>
        {label}
      </button>
      <span className="pending-action__note">
        {isDemo ? 'Not available in demo mode.' : 'Awaiting backend endpoint'} <code>{endpoint}</code>
      </span>
    </span>
  )
}

export function SimulatedNote({ children }: { children?: ReactNode }) {
  return <p className="sim-note">{children ?? 'Simulated participants and locations. No relation to KMF, Nandini or any real business.'}</p>
}
