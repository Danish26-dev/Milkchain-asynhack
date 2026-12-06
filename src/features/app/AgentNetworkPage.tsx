import { Link } from 'react-router'
import { ProvenanceTag } from '../../components/proof/Proof'
import { Badge, Card, DataTable, ErrorState, KV, LoadingBlock, PageHeader } from '../../components/ui'
import { fmtDateTime } from '../../lib/format'
import type { Agent } from '../../services/api/schemas'
import { useActivity, useAgents, useInvestigations } from '../../services/queries'
import { RiskBadge, StatusBadge } from './common'
import { EnsResolution } from './ens'

const STATUS_TONE = { online: 'green', degraded: 'yellow', offline: 'red', unknown: 'neutral' } as const

export function AgentStatus({ a }: { a: Agent }) {
  return (
    <Badge tone={STATUS_TONE[a.status]} dot title={a.lastActiveAt ? `Last active ${fmtDateTime(a.lastActiveAt)}` : 'No heartbeat reported'}>
      {a.status === 'unknown' ? 'Status unknown' : a.status}
    </Badge>
  )
}

export default function AgentNetworkPage() {
  const agents = useAgents()
  const queue = useInvestigations({ pageSize: 50 })
  const act = useActivity({ pageSize: 100 })
  // the live API reports role "investigator"; demo data uses the display name. Match the ENS name first.
  const inv = agents.data?.find((a) => a.ensName.split('.')[0] === 'investigator' || a.role === 'investigator' || a.role === 'Master Investigation Agent')
  const invActivity = (act.data?.items ?? []).filter((a) => inv && a.ensName === inv.ensName)

  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Agent Network" desc="The Master Investigation Agent and the specialised agents that feed it. Status and identity come from the backend and ENS, not from this app." actions={<Link className="ibtn" to="/app/agents">ENS directory</Link>} />
      {agents.isPending ? (
        <Card>
          <LoadingBlock />
        </Card>
      ) : agents.isError ? (
        <Card>
          <ErrorState error={agents.error} onRetry={() => agents.refetch()} />
        </Card>
      ) : (
        <div className="stack">
          {inv && (
            <Card title="Milk Chain Master Investigation Agent" actions={<AgentStatus a={inv} />}>
              <div className="grid grid--2">
                <div className="stack">
                  <p>{inv.description}</p>
                  <KV
                    items={[
                      ['Agent ENS identity', <span className="mono">{inv.ensName}</span>],
                      ['ENS resolution', <EnsResolution name={inv.ensName} />],
                      ['Monitoring status', inv.status === 'unknown' ? 'Not reported by backend' : inv.status],
                      ['Last active', inv.lastActiveAt ? fmtDateTime(inv.lastActiveAt) : '—'],
                      ['Record', <ProvenanceTag value={inv.provenance} />],
                    ]}
                  />
                </div>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
                    Capabilities
                  </h3>
                  <ul className="caps">
                    {inv.capabilities.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          )}

          <div className="grid grid--2">
            <Card title="Investigation queue" flush>
              {queue.data && (
                <DataTable
                  caption="Investigation queue"
                  rows={queue.data.items.filter((i) => i.status !== 'resolved')}
                  rowKey={(i) => i.caseId}
                  columns={[
                    { key: 'c', header: 'Case', render: (i) => <Link className="row-link mono" to={`/app/investigations/${i.caseId}`}>{i.caseId}</Link> },
                    { key: 'r', header: 'Risk', render: (i) => <RiskBadge risk={i.risk} /> },
                    { key: 's', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
                  ]}
                />
              )}
            </Card>
            <Card title="Recent investigation activity and evidence" flush>
              <DataTable
                caption="Recent investigation activity"
                rows={invActivity}
                rowKey={(a) => a.id}
                columns={[
                  { key: 't', header: 'Event', render: (a) => a.title },
                  { key: 'w', header: 'When', render: (a) => fmtDateTime(a.at), className: 'nowrap' },
                  { key: 'p', header: 'Record', render: (a) => <ProvenanceTag value={a.provenance} /> },
                ]}
              />
            </Card>
          </div>

          <Card title="Specialised agents" flush>
            <DataTable
              caption="Specialised agents"
              rows={(agents.data ?? []).filter((a) => a !== inv)}
              rowKey={(a) => a.id}
              columns={[
                { key: 'r', header: 'Agent', render: (a) => <strong>{a.role}</strong> },
                { key: 'e', header: 'ENS name', render: (a) => <span className="mono small">{a.ensName}</span> },
                { key: 'c', header: 'Capabilities', render: (a) => <span className="small">{a.capabilities.join(' · ')}</span> },
                { key: 's', header: 'Status', render: (a) => <AgentStatus a={a} /> },
              ]}
            />
          </Card>
        </div>
      )}
    </>
  )
}
