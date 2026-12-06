import { Link, useParams } from 'react-router'
import { IconInvestigate, IconUser } from '../../components/Icons'
import { ROLE_COLOR, SupplyMap, type MapLine, type MapMarker } from '../../components/map/SupplyMap'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, EmptyState, ErrorState, KV, LoadingBlock, Notice, PageHeader } from '../../components/ui'
import { fmtDateTime, titleCase } from '../../lib/format'
import type { Investigation } from '../../services/api/schemas'
import { useComplaints, useGovernance, useInvestigation } from '../../services/queries'
import { RiskBadge, StatusBadge, useParticipantIndex } from './common'
import { SignalCorrelation } from './SignalCorrelation'

export default function InvestigationDetailPage() {
  const { caseId = '' } = useParams()
  const q = useInvestigation(caseId)
  if (q.isPending)
    return (
      <Card>
        <LoadingBlock rows={8} />
      </Card>
    )
  if (q.isError)
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Card>
    )
  return <CaseView c={q.data} />
}

/** Who wrote the case text. Gemini text is served by the backend only after its citation guard passes. */
function NarrativeSource({ c }: { c: Investigation }) {
  if (c.narrative?.source === 'gemini')
    return (
      <Badge tone="blue" title={`Written by ${c.narrative.model ?? 'Gemini'} from the cited records${c.narrative.generatedAt ? ` on ${fmtDateTime(c.narrative.generatedAt)}` : ''}. Checked by the backend's citation guard; the deterministic text is kept below.`}>
        AI-written from cited records
      </Badge>
    )
  if (c.narrative?.source === 'deterministic') return <Badge tone="neutral">Deterministic evidence engine</Badge>
  return null
}

/** Record IDs cited in the reasoning that exist in the case evidence. */
function CitedRecords({ c }: { c: Investigation }) {
  const known = new Set(c.evidence.map((e) => e.id))
  const cited = [...new Set(c.reasoning.join(' ').match(/\b[A-Z]{2,}(?:-[A-Z0-9]+)+\b/g) ?? [])].filter((id) => known.has(id))
  if (!cited.length) return null
  return (
    <p className="small" style={{ marginTop: 'var(--sp-3)' }}>
      <span className="muted">Cited records: </span>
      {cited.map((id, i) => (
        <span key={id}>
          {i > 0 && ', '}
          <span className="mono">{id}</span>
        </span>
      ))}
    </p>
  )
}

function Section({ n, title, children, flush, actions, mooTarget }: { n: number; title: string; children: React.ReactNode; flush?: boolean; actions?: React.ReactNode; mooTarget?: string }) {
  return (
    <Card
      mooTarget={mooTarget}
      flush={flush}
      title={
        <span>
          <span className="case-n mono">{String(n).padStart(2, '0')}</span> {title}
        </span>
      }
      actions={actions}
    >
      {children}
    </Card>
  )
}

function CaseView({ c }: { c: Investigation }) {
  const idx = useParticipantIndex()
  const complaints = useComplaints({ caseId: c.caseId, pageSize: 50 })
  const gov = useGovernance()
  const demo = c.provenance === 'demo'

  const retailers = c.affectedRetailerIds.map((id) => idx.map.get(id)).filter((x): x is NonNullable<typeof x> => !!x)
  const movementPts = c.movements.flatMap((m) => [m.fromId, m.toId]).map((id) => idx.map.get(id)).filter((x): x is NonNullable<typeof x> => !!x)
  const markers: MapMarker[] = [
    ...[...new Map([...retailers, ...movementPts].map((p) => [p.id, p])).values()].map((p) => ({ id: p.id, lat: p.location.lat, lng: p.location.lng, color: ROLE_COLOR[p.role], stroke: c.affectedRetailerIds.includes(p.id) ? '#C2341B' : '#FFFFFF', radius: p.role === 'retailer' ? 7 : 9, label: `${p.name} · ${p.location.area}` })),
    ...c.scanEvents.map((s) => ({ id: s.id, lat: s.location.lat, lng: s.location.lng, color: '#C2341B', radius: 4, label: `${s.packageId} scanned · ${s.location.area} · ${fmtDateTime(s.at)}` })),
  ]
  const lines: MapLine[] = c.movements
    .map((m) => {
      const a = idx.map.get(m.fromId)
      const b = idx.map.get(m.toId)
      return a && b ? ({ id: m.shipmentId, from: [a.location.lat, a.location.lng], to: [b.location.lat, b.location.lng], color: '#1546D9', weight: 2.5 } as MapLine) : null
    })
    .filter((x): x is MapLine => !!x)

  const review = c.humanReview
  const proposals = (gov.data?.proposals ?? []).filter((p) => p.caseId === c.caseId)

  return (
    <>
      <PageHeader
        eyebrow="Investigation case"
        title={`${c.caseId}: ${c.title}`}
        desc={`${c.region} · opened ${fmtDateTime(c.openedAt)}`}
        actions={
          <>
            <RiskBadge risk={c.risk} />
            <StatusBadge status={c.status} />
            {demo && <Badge tone="outline">Simulated demonstration data</Badge>}
          </>
        }
      />
      <Notice tone="info">The Master Investigation Agent provides leads and recommendations. It does not declare any business guilty or order enforcement. Only authorised officers can approve actions.</Notice>

      <SignalCorrelation c={c} />

      <div className="case-grid">
        <Section n={1} title="Investigation summary" mooTarget="investigation-report" actions={<NarrativeSource c={c} />}>
          <p style={{ marginBottom: 'var(--sp-4)' }}>{c.summary}</p>
          <KV
            items={[
              ['Suspected distributor', c.suspectedDistributorId ? idx.name(c.suspectedDistributorId) : 'None identified'],
              ['Duplicate identity events', c.duplicateEvents],
              ['Consumer complaints', c.complaintCount],
              ['Affected retail outlets', c.affectedRetailerIds.length],
              ['Risk classification', <RiskBadge risk={c.risk} />],
            ]}
          />
        </Section>

        <Section n={11} title="Human review status">
          <div className={`review review--${review.status}`}>
            <span className="review__icon">
              <IconUser width={18} height={18} />
            </span>
            <div>
              <StatusBadge status={review.status} />
              <p className="small" style={{ marginTop: 6 }}>
                {review.status === 'awaiting_review' ? 'No officer has reviewed this case yet. Nothing has been actioned.' : review.status === 'in_review' ? `Being reviewed by ${review.reviewer ?? 'an officer'}.` : `${titleCase(review.status)} by ${review.reviewer ?? 'an officer'} on ${fmtDateTime(review.decidedAt)}.`}
              </p>
              {review.note && <p className="small muted">“{review.note}”</p>}
            </div>
          </div>
        </Section>
      </div>

      <Section n={7} title="Geographical map" mooTarget="investigation-map">
        {markers.length ? (
          <>
            <SupplyMap markers={markers} lines={lines} label={`Map for ${c.caseId}: recorded custody in blue, off-route scans in red`} height={420} />
            <p className="small muted" style={{ marginTop: 'var(--sp-2)' }}>
              Blue lines: recorded custody. Red dots: scans of the case identities. Red-outlined markers: affected outlets.
            </p>
          </>
        ) : (
          <EmptyState title="No locations recorded" />
        )}
      </Section>

      <Section n={8} title="Master Investigator reasoning" actions={<NarrativeSource c={c} />}>
        <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
          Inferred patterns, not findings. Each sentence cites the recorded evidence it rests on.
        </p>
        <ol className="reasoning">
          {c.reasoning.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ol>
        <CitedRecords c={c} />
        {c.narrative?.source === 'gemini' && c.analysis && (
          <details className="vr-proof" style={{ marginTop: 'var(--sp-3)' }}>
            <summary>Show the deterministic engine&rsquo;s own text</summary>
            <p className="small" style={{ margin: 'var(--sp-2) 0' }}>
              {c.analysis.summary}
            </p>
            <ol className="reasoning">
              {c.analysis.reasoning.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ol>
            <p className="small muted">Source: {c.analysis.engine}</p>
          </details>
        )}
      </Section>

      <div className="case-grid">
        <Section n={2} title="Duplicate QR history" flush>
          <DataTable
            caption="Duplicate QR scans"
            rows={c.scanEvents}
            rowKey={(s) => s.id}
            empty={<EmptyState title="No duplicate scans in this case" />}
            columns={[
              { key: 'p', header: 'Package', render: (s) => <span className="mono small">{s.packageId}</span> },
              { key: 'a', header: 'Area', render: (s) => s.location.area },
              { key: 't', header: 'Time', render: (s) => fmtDateTime(s.at), className: 'nowrap' },
              { key: 'r', header: 'On route', render: (s) => (s.onRecordedRoute ? <Badge tone="green">Yes</Badge> : <Badge tone="red">No</Badge>) },
            ]}
          />
        </Section>
        <Section n={3} title="Consumer complaints" flush>
          {complaints.isPending ? (
            <LoadingBlock rows={3} />
          ) : (
            <DataTable
              caption="Consumer complaints"
              rows={complaints.data?.items ?? []}
              rowKey={(x) => x.id}
              empty={<EmptyState title="No complaints linked" />}
              columns={[
                { key: 'r', header: 'Reference', render: (x) => <span className="mono small">{x.reference}</span> },
                { key: 'c', header: 'Category', render: (x) => titleCase(x.category) },
                { key: 'p', header: 'Package', render: (x) => <span className="mono small">{x.packageId}</span> },
                { key: 't', header: 'Received', render: (x) => fmtDateTime(x.submittedAt), className: 'nowrap' },
              ]}
            />
          )}
        </Section>
        <Section n={4} title="Distributor movements" flush>
          <DataTable
            caption="Distributor movements"
            rows={c.movements}
            rowKey={(m) => m.shipmentId}
            empty={<EmptyState title="No movements recorded" />}
            columns={[
              { key: 's', header: 'Shipment', render: (m) => <span className="mono small">{m.shipmentId}</span> },
              { key: 'f', header: 'From → To', render: (m) => `${idx.name(m.fromId)} → ${idx.name(m.toId)}` },
              { key: 't', header: 'When', render: (m) => fmtDateTime(m.at), className: 'nowrap' },
              { key: 'n', header: 'Note', render: (m) => <span className="small muted">{m.note ?? ''}</span> },
            ]}
          />
        </Section>
        <Section n={5} title="Retailer locations" flush>
          <DataTable
            caption="Affected retailers"
            rows={retailers}
            rowKey={(r) => r.id}
            empty={<EmptyState title="No retailers affected" />}
            columns={[
              { key: 'n', header: 'Retailer', render: (r) => r.name },
              { key: 'a', header: 'Area', render: (r) => r.location.area },
              { key: 'k', header: 'Risk', render: (r) => <RiskBadge risk={r.risk} /> },
            ]}
          />
        </Section>
      </div>

      <div className="case-grid">
        <Section n={6} title="Related batches">
          <ul className="small stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 'var(--sp-2)' }}>
            {c.batchIds.map((b) => (
              <li key={b}>
                <Link to="/app/lots" className="mono">
                  {b}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <Section n={9} title="Evidence references">
          <ul className="evidence">
            {c.evidence.map((e) => (
              <li key={e.id}>
                <span className="mono small">{e.id}</span>
                <span>
                  <strong>{e.kind}</strong>
                  <span className="small muted"> · {e.description}</span>
                </span>
                <ProvenanceTag value={e.provenance} />
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section n={10} title="Recommended actions" actions={<Badge tone="navy">Agent recommendations</Badge>} mooTarget="investigation-recommendations">
        <ul className="recs">
          {c.recommendations.map((r) => {
            const p = proposals.find((x) => x.id === r.proposalId)
            return (
              <li key={r.id} className="rec">
                <span className="rec__icon" aria-hidden="true">
                  <IconInvestigate width={18} height={18} />
                </span>
                <div className="rec__body">
                  <p className="rec__action">{r.action}</p>
                  <p className="small muted">{r.rationale}</p>
                </div>
                <div className="rec__state">
                  {r.requiresApproval ? (
                    p ? (
                      <>
                        <StatusBadge status={p.status} />
                        <Link className="small" to="/app/governance">
                          {p.id} in governance
                        </Link>
                      </>
                    ) : (
                      <Badge tone="yellow">Needs officer approval</Badge>
                    )
                  ) : (
                    <Badge tone="neutral">Advisory</Badge>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <p className="small muted" style={{ marginTop: 'var(--sp-3)' }}>
          Recommendations are not actions. Anything that needs approval goes through the governed account and is executed only after an authorised officer approves it with their wallet.
        </p>
      </Section>

      <Section n={12} title="On-chain references">
        {(() => {
          const refs = [...c.evidence.filter((e) => e.chainRef).map((e) => ({ id: e.id, label: e.kind, ref: e.chainRef! })), ...proposals.filter((p) => p.chainRef).map((p) => ({ id: p.id, label: `Proposal ${p.id}`, ref: p.chainRef! }))]
          return refs.length ? (
            <KV items={refs.map((r) => [`${r.id} · ${r.label}`, <TransactionLink chainRef={r.ref} />])} />
          ) : (
            <p className="small muted">{demo ? 'None. Demo cases have no on-chain records.' : 'No on-chain records are linked to this case yet.'}</p>
          )
        })()}
      </Section>
    </>
  )
}
