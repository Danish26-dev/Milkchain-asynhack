import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ROLE_COLOR, SupplyMap, type MapLine, type MapMarker, type MapZone } from '../../components/map/SupplyMap'
import { ProvenanceTag } from '../../components/proof/Proof'
import { Badge, Card, Drawer, ErrorState, KV, LoadingBlock, PageHeader } from '../../components/ui'
import { fmtDateTime, fmtNum, ROLE_LABEL, shortHex } from '../../lib/format'
import type { Participant, RiskLevel, Role } from '../../services/api/schemas'
import { useActivity, useInvestigations, useParticipants, useShipments, useVerification } from '../../services/queries'
import { emitGuide } from '../guide/events'
import { RiskBadge, SimulatedNote, StatusBadge } from './common'

const ROLES: Role[] = ['farmer', 'collection_centre', 'processor', 'distributor', 'retailer']

export default function NetworkPage() {
  const parts = useParticipants({ pageSize: 500 })
  const ships = useShipments({ pageSize: 200 })
  const inv = useInvestigations({ pageSize: 50 })
  const [roles, setRoles] = useState<Set<Role>>(new Set(ROLES))
  const [risk, setRisk] = useState<RiskLevel | 'all' | 'flagged'>('all')
  const [area, setArea] = useState('')
  const [batch, setBatch] = useState('')
  const [shipment, setShipment] = useState('')
  const [selected, setSelectedRaw] = useState<string | null>(null)
  const [params] = useSearchParams()
  const trace = params.get('trace')
  const traced = useVerification(trace ?? undefined)
  const list = useMemo(() => parts.data?.items ?? [], [parts.data])
  const byId = useMemo(() => new Map(list.map((p) => [p.id, p])), [list])

  const setSelected = (id: string | null) => {
    setSelectedRaw(id)
    const p = id ? byId.get(id) : null
    if (p) emitGuide(p.role === 'processor' ? 'processor-selected' : 'participant-selected', { id: p.id, role: p.role })
  }

  // the traced package's recorded route: farm → collection centre → processor → distributor → retailer
  const trail = useMemo(() => {
    const ids = [...new Set((traced.data?.journey ?? []).map((e) => e.participant.id))]
    return ids.map((id) => byId.get(id)).filter((p): p is Participant => !!p).map((p) => [p.location.lat, p.location.lng] as [number, number])
  }, [traced.data, byId])
  const areas = useMemo(() => [...new Set(list.map((p) => p.location.area))].sort(), [list])
  const batches = useMemo(() => [...new Set(list.flatMap((p) => p.relatedBatchIds))].sort(), [list])
  const shipmentObj = ships.data?.items.find((s) => s.id === shipment)

  const visible = (p: Participant) =>
    roles.has(p.role) &&
    (risk === 'all' || (risk === 'flagged' ? p.risk !== 'none' : p.risk === risk)) &&
    (!area || p.location.area === area) &&
    (!batch || p.relatedBatchIds.includes(batch)) &&
    (!shipmentObj || p.id === shipmentObj.fromId || p.id === shipmentObj.toId)

  const markers: MapMarker[] = list
    .filter((p) => roles.has(p.role))
    .map((p) => ({
      id: p.id,
      lat: p.location.lat,
      lng: p.location.lng,
      color: ROLE_COLOR[p.role],
      stroke: p.risk === 'high' ? '#C2341B' : p.role === 'collection_centre' ? '#101C36' : '#FFFFFF',
      radius: p.role === 'processor' ? 11 : p.role === 'distributor' ? 9 : p.role === 'farmer' ? 5 : 7,
      label: `${p.name} · ${ROLE_LABEL[p.role]}${p.risk !== 'none' ? ` · ${p.risk} risk` : ''}`,
      selected: p.id === selected,
      dim: !visible(p),
    }))

  const lines: MapLine[] = (ships.data?.items ?? [])
    .map((s) => {
      const a = byId.get(s.fromId)
      const b = byId.get(s.toId)
      if (!a || !b || !roles.has(a.role) || !roles.has(b.role)) return null
      return { id: s.id, from: [a.location.lat, a.location.lng], to: [b.location.lat, b.location.lng], color: s.status === 'discrepancy' ? '#C2341B' : '#1546D9', dashed: s.status === 'in_transit', dim: shipment ? s.id !== shipment : !(visible(a) && visible(b)) } as MapLine
    })
    .filter((x): x is MapLine => !!x)

  // suspicious clusters: centroid of each open case's scan events
  const zones: MapZone[] = (inv.data?.items ?? [])
    .filter((i) => i.status !== 'resolved' && i.risk === 'high')
    .flatMap((i) => {
      const pts = i.affectedRetailerIds.map((id) => byId.get(id)).filter((p): p is Participant => !!p)
      if (!pts.length) return []
      const lat = pts.reduce((s, p) => s + p.location.lat, 0) / pts.length
      const lng = pts.reduce((s, p) => s + p.location.lng, 0) / pts.length
      const r = Math.max(...pts.map((p) => Math.hypot((p.location.lat - lat) * 111e3, (p.location.lng - lng) * 108e3))) + 1500
      return [{ id: i.caseId, lat, lng, radiusM: r, color: '#C2341B', label: `${i.caseId} · suspicious activity cluster` }]
    })

  const toggleRole = (r: Role) => setRoles((cur) => {
    const next = new Set(cur)
    if (next.has(r)) next.delete(r)
    else next.add(r)
    return next
  })

  const shown = list.filter(visible)

  return (
    <>
      <PageHeader eyebrow="Supply network" title="Bengaluru Supply Network" desc="Participants, shipments and suspicious clusters on one map. Select a marker for details." />

      {trace && trail.length > 1 && (
        <p className="trace-note" role="status">
          <span className="legend-dot" style={{ background: '#F9B318', borderColor: '#101C36' }} aria-hidden="true" /> Tracing the recorded journey of <span className="mono">{trace}</span> ({trail.length} custody stops)
        </p>
      )}
      <div className="toolbar" role="group" aria-label="Map filters" data-moo-target="network-legend">
        <fieldset className="chips" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="visually-hidden">Participant category</legend>
          {ROLES.map((r) => (
            <button key={r} className="chip" aria-pressed={roles.has(r)} onClick={() => toggleRole(r)}>
              <span className="legend-dot" style={{ background: ROLE_COLOR[r] }} aria-hidden="true" /> {ROLE_LABEL[r]}
            </button>
          ))}
        </fieldset>
        <span className="toolbar__spacer" />
        <label className="visually-hidden" htmlFor="f-risk">Risk status</label>
        <select id="f-risk" className="select" value={risk} onChange={(e) => setRisk(e.target.value as typeof risk)}>
          <option value="all">All risk levels</option>
          <option value="flagged">Any risk signal</option>
          <option value="high">High risk</option>
          <option value="medium">Medium risk</option>
          <option value="none">No signals</option>
        </select>
        <label className="visually-hidden" htmlFor="f-area">Region</label>
        <select id="f-area" className="select" value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <label className="visually-hidden" htmlFor="f-batch">Batch</label>
        <select id="f-batch" className="select" value={batch} onChange={(e) => setBatch(e.target.value)}>
          <option value="">All batches</option>
          {batches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <label className="visually-hidden" htmlFor="f-ship">Shipment</label>
        <select id="f-ship" className="select" value={shipment} onChange={(e) => setShipment(e.target.value)}>
          <option value="">All shipments</option>
          {(ships.data?.items ?? []).map((s) => (
            <option key={s.id}>{s.id}</option>
          ))}
        </select>
      </div>

      {parts.isPending ? (
        <Card>
          <LoadingBlock />
        </Card>
      ) : parts.isError ? (
        <Card>
          <ErrorState error={parts.error} onRetry={() => parts.refetch()} />
        </Card>
      ) : (
        <div className="network-grid">
          <div data-moo-target="supply-chain-map">
            <SupplyMap markers={markers} lines={lines} zones={zones} onSelect={setSelected} trail={trail.length > 1 ? trail : undefined} label="Map of simulated Bengaluru supply-chain participants" height="min(70vh, 640px)" />
            <SimulatedNote />
          </div>
          <Card title={`${shown.length} participants`} sub="Matching the current filters" flush>
            <ul className="plist">
              {shown.map((p) => (
                <li key={p.id}>
                  <button className={`plist__item ${selected === p.id ? 'is-on' : ''}`} onClick={() => setSelected(p.id)} data-moo-target={p.role === 'processor' ? 'processor-node' : undefined}>
                    <span className="legend-dot" style={{ background: ROLE_COLOR[p.role], borderColor: p.role === 'collection_centre' ? '#101C36' : undefined }} aria-hidden="true" />
                    <span className="plist__main">
                      <span className="plist__name">{p.name}</span>
                      <span className="small muted">
                        {ROLE_LABEL[p.role]} · {p.location.area}
                      </span>
                    </span>
                    {p.risk !== 'none' && <RiskBadge risk={p.risk} />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <ParticipantDrawer participant={selected ? byId.get(selected) ?? null : null} onClose={() => setSelected(null)} />
    </>
  )
}

export function ParticipantDrawer({ participant: p, onClose }: { participant: Participant | null; onClose: () => void }) {
  const ships = useShipments({ participantId: p?.id, pageSize: 10 })
  const act = useActivity({ pageSize: 100 })
  const recent = (act.data?.items ?? []).filter((a) => p && a.actor === p.id).slice(0, 5)
  return (
    <Drawer open={!!p} onClose={onClose} title={p?.name ?? ''}>
      {p && (
        <>
          <div className="row">
            <Badge tone="navy">{ROLE_LABEL[p.role]}</Badge>
            <RiskBadge risk={p.risk} />
            {p.simulated && <Badge tone="outline">Simulated participant</Badge>}
          </div>
          <KV
            items={[
              ['Participant ID', <span className="mono">{p.id}</span>],
              ['Role', ROLE_LABEL[p.role]],
              ['ENS name', p.ensName ? <span className="mono">{p.ensName}</span> : 'None recorded'],
              ['Wallet address', p.walletAddress ? <span className="hash">{shortHex(p.walletAddress, 6)}</span> : 'None recorded'],
              ['Location', `${p.location.area}, Bengaluru (${p.location.lat.toFixed(3)}, ${p.location.lng.toFixed(3)})`],
              ['Current inventory', p.inventory ? `${fmtNum(p.inventory.cartons)} cartons · ${fmtNum(p.inventory.packages)} packages` : '—'],
              ['Related batches', p.relatedBatchIds.length ? p.relatedBatchIds.join(', ') : '—'],
            ]}
          />
          {p.ensName && <p className="small muted">The ENS name above is what the backend reports. Resolve it in the Agent Directory to check it on-chain.</p>}
          <section>
            <h3 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
              Risk signals
            </h3>
            {p.riskSignals.length ? (
              <ul className="small" style={{ margin: 0, paddingLeft: '1.2em' }}>
                {p.riskSignals.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="small muted">No risk signals.</p>
            )}
          </section>
          <section>
            <h3 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
              Recent shipments
            </h3>
            {ships.data?.items.length ? (
              <ul className="small stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 'var(--sp-2)' }}>
                {ships.data.items.map((s) => (
                  <li key={s.id} className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="mono">{s.id}</span>
                    <span className="muted">{fmtDateTime(s.dispatchedAt)}</span>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">None recorded.</p>
            )}
          </section>
          <section>
            <h3 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
              Recent transactions
            </h3>
            {recent.length ? (
              <ul className="small stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 'var(--sp-2)' }}>
                {recent.map((a) => (
                  <li key={a.id} className="row" style={{ justifyContent: 'space-between' }}>
                    <span>{a.title}</span>
                    <ProvenanceTag value={a.provenance} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">No recorded activity.</p>
            )}
            <Link to="/app/activity" className="small">
              Open activity explorer
            </Link>
          </section>
        </>
      )}
    </Drawer>
  )
}
