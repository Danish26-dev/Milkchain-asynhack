import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { ProvenanceTag } from '../../components/proof/Proof'
import { Badge, Card, ErrorState, KV, LoadingBlock, Notice } from '../../components/ui'
import { fmtDateTime, titleCase } from '../../lib/format'
import type { Complaint } from '../../services/api/schemas'
import { myComplaints } from '../../services/db'
import { useComplaint } from '../../services/queries'
import { CATEGORIES } from './NewComplaintPage'

const STATUS_TONE: Record<Complaint['status'], 'blue' | 'yellow' | 'green' | 'neutral'> = {
  received: 'blue',
  under_review: 'yellow',
  linked_to_investigation: 'yellow',
  resolved: 'green',
  closed: 'neutral',
}

const INV_LABEL: Record<Complaint['investigationStatus'], string> = {
  none: 'Not linked to an investigation',
  queued: 'Queued for the investigation agent',
  open: 'Part of an open investigation',
  closed: 'Investigation closed',
}

export default function ComplaintDetailPage() {
  const { complaintId = '' } = useParams()
  const q = useComplaint(complaintId)
  const local = useQuery({ queryKey: ['local', 'complaint', complaintId], queryFn: async () => (await myComplaints.all()).find((c) => c.id === complaintId) ?? null })

  if (q.isPending) return <LoadingBlock rows={6} label="Loading report" />

  if (q.isError) {
    return (
      <>
        <h1 className="cx-h1">{local.data?.reference ?? 'Report'}</h1>
        {local.data && (
          <Card>
            <KV items={[['Product', local.data.productName ?? local.data.packageId], ['Submitted', fmtDateTime(local.data.submittedAt)], ['Current status', 'Unavailable right now']]} />
          </Card>
        )}
        <div className="card">
          <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
        </div>
      </>
    )
  }

  const c = q.data
  const cat = CATEGORIES.find((x) => x.value === c.category)?.label ?? titleCase(c.category)
  return (
    <>
      <header data-moo-target="complaint-recorded">
        <p className="cx-recorded" role="status">
          Complaint recorded
        </p>
        <p className="cx-section-title" style={{ marginBottom: 4 }}>
          Report reference
        </p>
        <h1 className="cx-h1 mono">{c.reference}</h1>
      </header>
      {c.provenance === 'demo' && <Notice tone="info">Demo report. It exists only in this browser and was not sent anywhere.</Notice>}

      <Card>
        <div className="row" style={{ marginBottom: 'var(--sp-3)' }}>
          <Badge tone={STATUS_TONE[c.status]} dot>
            {titleCase(c.status)}
          </Badge>
          <ProvenanceTag value={c.provenance} />
        </div>
        <KV
          items={[
            ['Product', c.productName ?? local.data?.productName ?? '—'],
            ['Package ID', <span className="mono">{c.packageId}</span>],
            ['Batch', c.batchId ? <span className="mono">{c.batchId}</span> : '—'],
            ['Category', cat],
            ['Submitted', fmtDateTime(c.submittedAt)],
            ['Investigation', `${INV_LABEL[c.investigationStatus]}${c.caseId ? ` (${c.caseId})` : ''}`],
          ]}
        />
      </Card>

      <Card title="Updates">
        <ol className="cx-updates">
          {[...c.updates].reverse().map((u, i) => (
            <li key={i}>
              <span className="small muted">{fmtDateTime(u.at)}</span>
              <p>{u.message}</p>
            </li>
          ))}
        </ol>
      </Card>

      <p className="small muted">Milk Chain reports help investigators find patterns. They are not complaints to FSSAI. For urgent food-safety concerns, contact the authority directly.</p>
      <Link to="/consumer/complaints" className="cx-link-btn" style={{ justifySelf: 'start' }}>
        All reports
      </Link>
      <style>{`.cx-updates{list-style:none;margin:0;padding:0;display:grid;gap:var(--sp-3)}.cx-updates li{padding-left:var(--sp-4);border-left:2px solid var(--mc-cobalt)}`}</style>
    </>
  )
}
