import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Card, Chips, DataTable, ErrorState, LoadingBlock, PageHeader, Pager } from '../../components/ui'
import { fmtDateTime } from '../../lib/format'
import type { InvestigationSummary } from '../../services/api/schemas'
import { useInvestigations } from '../../services/queries'
import { RiskBadge, StatusBadge, useParticipantIndex } from './common'

type RiskF = 'all' | InvestigationSummary['risk']
type StatusF = 'all' | InvestigationSummary['status']

export default function InvestigationsPage() {
  const [risk, setRisk] = useState<RiskF>('all')
  const [status, setStatus] = useState<StatusF>('all')
  const [page, setPage] = useState(1)
  const q = useInvestigations({ risk: risk === 'all' ? undefined : risk, status: status === 'all' ? undefined : status, page, pageSize: 20 })
  const idx = useParticipantIndex()
  const nav = useNavigate()

  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Investigation Command Centre" desc="Cases raised by the Master Investigation Agent. The agent produces leads and recommendations. Officers decide what happens." actions={<Link className="ibtn" to="/app/agent-network">Agent profile</Link>} />
      <div className="toolbar">
        <Chips label="Risk level" value={risk} onChange={(v) => (setRisk(v), setPage(1))} options={[{ value: 'all', label: 'All risk' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} />
        <Chips label="Status" value={status} onChange={(v) => (setStatus(v), setPage(1))} options={[{ value: 'all', label: 'All status' }, { value: 'open', label: 'Open' }, { value: 'under_review', label: 'Under review' }, { value: 'resolved', label: 'Resolved' }]} />
      </div>
      <Card flush>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            <DataTable
              caption="Investigations"
              rows={q.data.items}
              rowKey={(i) => i.caseId}
              onRowClick={(i) => nav(`/app/investigations/${i.caseId}`)}
              columns={[
                { key: 'id', header: 'Case ID', render: (i) => <Link className="row-link mono" to={`/app/investigations/${i.caseId}`} onClick={(e) => e.stopPropagation()}>{i.caseId}</Link> },
                { key: 'r', header: 'Risk', render: (i) => <RiskBadge risk={i.risk} /> },
                { key: 'd', header: 'Suspected distributor', render: (i) => (i.suspectedDistributorId ? idx.name(i.suspectedDistributorId) : <span className="muted">None identified</span>) },
                { key: 'reg', header: 'Region', render: (i) => i.region },
                { key: 'b', header: 'Related batch', render: (i) => <span className="mono small">{i.batchIds.join(', ')}</span> },
                { key: 'dup', header: 'Duplicate events', render: (i) => i.duplicateEvents, className: 'num' },
                { key: 'c', header: 'Complaints', render: (i) => i.complaintCount, className: 'num' },
                { key: 'ret', header: 'Affected retailers', render: (i) => i.affectedRetailerIds.length, className: 'num' },
                { key: 's', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
                { key: 'o', header: 'Opened', render: (i) => fmtDateTime(i.openedAt), className: 'nowrap' },
              ]}
            />
            <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  )
}
