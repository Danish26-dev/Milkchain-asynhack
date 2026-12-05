import { Link } from 'react-router'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, EmptyState, ErrorState, KV, LoadingBlock, Notice, PageHeader, Stat } from '../../components/ui'
import { isDemo } from '../../config/env'
import { fmtDateTime, fmtNum, ROLE_LABEL } from '../../lib/format'
import type { MilkBatch, Participant, ProductionLot, Shipment } from '../../services/api/schemas'
import { useActivity, useBatches, useLots, useParticipant, useQualityTests, useShipments } from '../../services/queries'
import { PendingAction, StatusBadge, useParticipantIndex } from './common'
import { useSession } from './session'
import { ConnectPrompt } from './web3/WalletUI'

export default function DashboardPage() {
  const s = useSession()
  const me = useParticipant(s.participantId ?? undefined)

  if (!s.viewRole) {
    return (
      <>
        <PageHeader eyebrow="Dashboard" title="Supply chain dashboard" />
        {s.connected ? (
          <Card>
            <EmptyState title="No role is registered for this wallet" body="Ask the Milk Chain administrator to register your address as a participant. Roles are assigned by the backend and enforced on-chain, never by this app." />
          </Card>
        ) : (
          <ConnectPrompt reason="Connect the wallet registered to your organisation to see its dashboard." />
        )}
      </>
    )
  }

  if (s.viewRole === 'food_safety_officer' || s.viewRole === 'administrator') return <AuthorityDashboard />

  return (
    <>
      <PageHeader eyebrow={`${ROLE_LABEL[s.viewRole]} dashboard`} title={me.data?.name ?? 'Your organisation'} desc={me.data ? `${me.data.id} · ${me.data.location.area}, Bengaluru` : undefined} />
      {s.viewRoleSource === 'preview' && <Notice tone="info">Previewing the {ROLE_LABEL[s.viewRole].toLowerCase()} view as synthetic participant {s.participantId}. This preview grants no permissions.</Notice>}
      {!s.participantId ? (
        <Card>
          <EmptyState title="No participant linked" body="The backend has not linked a participant record to this address." />
        </Card>
      ) : me.isPending ? (
        <Card>
          <LoadingBlock />
        </Card>
      ) : me.isError ? (
        <Card>
          <ErrorState error={me.error} onRetry={() => me.refetch()} />
        </Card>
      ) : (
        <div className="stack" style={{ marginTop: 'var(--sp-4)' }}>
          {s.viewRole === 'farmer' && <FarmerView p={me.data} />}
          {s.viewRole === 'collection_centre' && <CollectionView p={me.data} />}
          {s.viewRole === 'processor' && <ProcessorView p={me.data} />}
          {s.viewRole === 'distributor' && <DistributorView p={me.data} />}
          {s.viewRole === 'retailer' && <RetailerView p={me.data} />}
        </div>
      )}
    </>
  )
}

function Identity({ p, extra = [] }: { p: Participant; extra?: [string, React.ReactNode][] }) {
  return (
    <Card title="Identity" actions={p.simulated ? <Badge tone="outline">Simulated</Badge> : undefined}>
      <KV
        items={[
          ['Participant ID', <span className="mono">{p.id}</span>],
          ['Role', ROLE_LABEL[p.role]],
          ['Location', `${p.location.area}, Bengaluru`],
          ['ENS name', p.ensName ?? 'None recorded'],
          ['Wallet', p.walletAddress ? <span className="hash">{p.walletAddress}</span> : 'None recorded'],
          ...extra,
        ]}
      />
    </Card>
  )
}

function BatchTable({ rows, caption, name }: { rows: MilkBatch[]; caption: string; name: (id: string) => string }) {
  return (
    <DataTable
      caption={caption}
      rows={rows}
      rowKey={(b) => b.id}
      columns={[
        { key: 'id', header: 'Batch', render: (b) => <span className="mono">{b.id}</span> },
        { key: 'cc', header: 'Collection centre', render: (b) => name(b.collectionCentreId) },
        { key: 'farmers', header: 'Farmers', render: (b) => b.farmerIds.length, className: 'num' },
        { key: 'vol', header: 'Volume', render: (b) => `${fmtNum(b.volumeLitres)} L`, className: 'num' },
        { key: 'at', header: 'Collected', render: (b) => fmtDateTime(b.collectedAt), className: 'nowrap' },
        { key: 'st', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
      ]}
    />
  )
}

function RecentActivity({ actor }: { actor: string }) {
  const a = useActivity({ pageSize: 100 })
  const rows = (a.data?.items ?? []).filter((x) => x.actor === actor).slice(0, 6)
  return (
    <Card title="Recent activity" flush>
      {a.isPending ? (
        <LoadingBlock rows={3} />
      ) : (
        <DataTable
          caption="Recent activity"
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState title="No recorded activity" />}
          columns={[
            { key: 't', header: 'Event', render: (r) => r.title },
            { key: 'at', header: 'When', render: (r) => fmtDateTime(r.at), className: 'nowrap' },
            { key: 'p', header: 'Record', render: (r) => <ProvenanceTag value={r.provenance} /> },
            { key: 'tx', header: 'Transaction', render: (r) => <TransactionLink chainRef={r.chainRef} /> },
          ]}
        />
      )}
    </Card>
  )
}

function FarmerView({ p }: { p: Participant }) {
  const idx = useParticipantIndex()
  const b = useBatches({ farmerId: p.id, pageSize: 50 })
  const lots = useLots({ pageSize: 50 })
  const rows = b.data?.items ?? []
  const centres = [...new Set(rows.map((r) => r.collectionCentreId))]
  const myLots = (lots.data?.items ?? []).filter((l) => l.inputBatchIds.some((id) => rows.some((r) => r.id === id)))
  return (
    <>
      <div className="grid grid--stats">
        <Stat label="Milk supply records" value={rows.length} />
        <Stat label="Litres supplied (pooled batches)" value={fmtNum(rows.reduce((s, r) => s + r.volumeLitres / r.farmerIds.length, 0))} foot={<span className="small muted">Batch volume shared equally per farmer</span>} />
        <Stat label="Production lots using your milk" value={myLots.length} />
      </div>
      <div className="grid grid--2">
        <Identity p={p} />
        <Card title="Collection centre">
          {centres.length ? (
            <ul className="small stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 'var(--sp-2)' }}>
              {centres.map((c) => (
                <li key={c}>
                  <strong>{idx.name(c)}</strong>
                  <div className="muted">{idx.map.get(c)?.location.area}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">No collection centre recorded.</p>
          )}
        </Card>
      </div>
      <Card title="Milk supply records" flush>
        {b.isPending ? <LoadingBlock /> : b.isError ? <ErrorState error={b.error} /> : <BatchTable rows={rows} caption="Milk supply records" name={idx.name} />}
      </Card>
      <Card title="Associated production lots" flush>
        <LotTable rows={myLots} />
      </Card>
      <RecentActivity actor={p.id} />
    </>
  )
}

function CollectionView({ p }: { p: Participant }) {
  const idx = useParticipantIndex()
  const b = useBatches({ collectionCentreId: p.id, pageSize: 50 })
  const t = useQualityTests({ pageSize: 100 })
  const rows = b.data?.items ?? []
  const tests = (t.data?.items ?? []).filter((x) => rows.some((r) => r.id === x.batchId))
  const farmers = [...new Set(rows.flatMap((r) => r.farmerIds))]
  return (
    <>
      <div className="grid grid--stats">
        <Stat label="Incoming milk records" value={rows.length} />
        <Stat label="Farmers submitting" value={farmers.length} />
        <Stat label="Litres aggregated" value={fmtNum(rows.reduce((s, r) => s + r.volumeLitres, 0))} />
        <Stat label="Batches transferred to processor" value={rows.filter((r) => r.status === 'accepted' || r.status === 'transferred').length} />
      </div>
      <Card title="Incoming milk and batch aggregation" flush actions={<PendingAction label="Record incoming milk" endpoint="POST /batches" />}>
        {b.isPending ? <LoadingBlock /> : <BatchTable rows={rows} caption="Incoming milk" name={idx.name} />}
      </Card>
      <div className="grid grid--2">
        <Identity p={p} />
        <Card title="Farmer submissions">
          <ul className="small stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 'var(--sp-2)' }}>
            {farmers.map((f) => (
              <li key={f} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{idx.name(f)}</span>
                <span className="muted">{rows.filter((r) => r.farmerIds.includes(f)).length} batches</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Quality-test evidence" actions={<PendingAction label="Attach test report" endpoint="POST /quality-tests" />}>
          <TestsList tests={tests} />
        </Card>
      </div>
      <RecentActivity actor={p.id} />
    </>
  )
}

function TestsList({ tests }: { tests: { id: string; batchId: string; testedAt: string; parameters: { result: string }[]; provenance: 'onchain' | 'offchain' | 'signed' | 'demo' }[] }) {
  if (!tests.length) return <p className="small muted">No test records.</p>
  return (
    <ul className="small stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 'var(--sp-2)' }}>
      {tests.map((x) => {
        const fail = x.parameters.some((p) => p.result === 'fail')
        return (
          <li key={x.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span>
              <span className="mono">{x.id}</span> <span className="muted">· {x.batchId}</span>
            </span>
            <span className="row">
              <Badge tone={fail ? 'red' : 'green'}>{fail ? 'Outside limits' : 'Within limits'}</Badge>
              <ProvenanceTag value={x.provenance} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function LotTable({ rows }: { rows: ProductionLot[] }) {
  return (
    <DataTable
      caption="Production lots"
      rows={rows}
      rowKey={(l) => l.id}
      empty={<EmptyState title="No production lots" />}
      columns={[
        { key: 'id', header: 'Lot', render: (l) => <span className="mono">{l.id}</span> },
        { key: 'p', header: 'Product', render: (l) => l.productName },
        { key: 'in', header: 'Input batches', render: (l) => l.inputBatchIds.length, className: 'num' },
        { key: 'pk', header: 'Packages', render: (l) => fmtNum(l.packageCount), className: 'num' },
        { key: 'ct', header: 'Cartons', render: (l) => fmtNum(l.cartonCount), className: 'num' },
        { key: 'rec', header: 'Identities / shipped', render: (l) => `${fmtNum(l.reconciliation.identitiesIssued)} / ${fmtNum(l.reconciliation.shipped)}`, className: 'num nowrap' },
        { key: 'root', header: 'Batch commitment', render: (l) => (l.commitment ? <TransactionLink chainRef={l.commitment} /> : <span className="small muted">{l.provenance === 'demo' ? 'Demo · not on-chain' : 'Not committed'}</span>) },
      ]}
    />
  )
}

function ProcessorView({ p }: { p: Participant }) {
  const idx = useParticipantIndex()
  const b = useBatches({ pageSize: 50 })
  const t = useQualityTests({ pageSize: 100 })
  const lots = useLots({ processorId: p.id, pageSize: 50 })
  const ls = lots.data?.items ?? []
  const incoming = (b.data?.items ?? []).filter((x) => x.status !== 'accepted')
  return (
    <>
      <div className="grid grid--stats">
        <Stat label="Batches awaiting decision" value={incoming.filter((x) => x.status !== 'rejected').length} />
        <Stat label="Production lots" value={ls.length} />
        <Stat label="Package identities issued" value={fmtNum(ls.reduce((s, l) => s + l.reconciliation.identitiesIssued, 0))} />
        <Stat label="Cartons" value={fmtNum(ls.reduce((s, l) => s + l.cartonCount, 0))} />
      </div>
      <Card title="Incoming batches" sub="Batches from collection centres and their test outcome" flush actions={<PendingAction label="Accept selected batch" endpoint="POST /batches/:id/acceptance" />}>
        {b.isPending ? <LoadingBlock /> : <BatchTable rows={b.data?.items ?? []} caption="Incoming batches" name={idx.name} />}
      </Card>
      <Identity p={p} extra={[['Production lots', String(ls.length)]]} />
      <div className="grid grid--2">
        <Card title="Test evidence">
          <TestsList tests={t.data?.items ?? []} />
        </Card>
        <Card title="Package identity generation" actions={<PendingAction label="Issue identities for a lot" endpoint="POST /lots/:id/identities" />}>
          <p className="small muted">Identities are generated by the backend; the processor commits each lot’s Merkle root through the governed account. Carton aggregation follows the lot’s carton count.</p>
          <KV items={ls.map((l) => [l.id, `${fmtNum(l.reconciliation.identitiesIssued)} identities in ${fmtNum(l.cartonCount)} cartons (${Math.round(l.packageCount / l.cartonCount)} per carton)`] as [string, string])} />
        </Card>
      </div>
      <Card title="Production lots and reconciliation" flush>
        {lots.isPending ? <LoadingBlock /> : <LotTable rows={ls} />}
      </Card>
      <RecentActivity actor={p.id} />
    </>
  )
}

export function ShipmentTable({ rows, name, caption }: { rows: Shipment[]; name: (id: string) => string; caption: string }) {
  return (
    <DataTable
      caption={caption}
      rows={rows}
      rowKey={(s) => s.id}
      empty={<EmptyState title="No shipments" />}
      columns={[
        { key: 'id', header: 'Shipment', render: (s) => <span className="mono">{s.id}</span> },
        { key: 'f', header: 'From', render: (s) => name(s.fromId) },
        { key: 't', header: 'To', render: (s) => name(s.toId) },
        { key: 'c', header: 'Cartons', render: (s) => s.cartonIds.length, className: 'num' },
        { key: 'd', header: 'Dispatched', render: (s) => fmtDateTime(s.dispatchedAt), className: 'nowrap' },
        { key: 'r', header: 'Received', render: (s) => fmtDateTime(s.receivedAt), className: 'nowrap' },
        { key: 'st', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
        { key: 'pv', header: 'Record', render: (s) => <ProvenanceTag value={s.provenance} /> },
      ]}
    />
  )
}

function DistributorView({ p }: { p: Participant }) {
  const idx = useParticipantIndex()
  const sh = useShipments({ participantId: p.id, pageSize: 100 })
  const rows = sh.data?.items ?? []
  const incoming = rows.filter((s) => s.toId === p.id)
  const outgoing = rows.filter((s) => s.fromId === p.id)
  return (
    <>
      {p.risk !== 'none' && (
        <Notice tone={p.risk === 'high' ? 'danger' : 'warn'}>
          Risk signals on this distributor: {p.riskSignals.join('; ')}. Signals are leads for review, not findings.
        </Notice>
      )}
      <div className="grid grid--stats">
        <Stat label="Incoming shipments" value={incoming.length} />
        <Stat label="Cartons in inventory" value={fmtNum(p.inventory?.cartons)} />
        <Stat label="Packages in inventory" value={fmtNum(p.inventory?.packages)} />
        <Stat label="Retailer transfers" value={outgoing.length} />
      </div>
      <Card title="Incoming shipments" flush actions={<PendingAction label="Confirm receipt" endpoint="POST /shipments/:id/receipt" />}>
        {sh.isPending ? <LoadingBlock /> : <ShipmentTable rows={incoming} name={idx.name} caption="Incoming shipments" />}
      </Card>
      <Identity p={p} />
      <Card title="Carton identities received" sub="First cartons of each incoming shipment">
        <p className="small mono" style={{ lineHeight: 1.9 }}>
          {incoming.flatMap((s) => s.cartonIds.slice(0, 6)).join('  ') || '—'}
        </p>
      </Card>
      <Card title="Retailer transfers and custody history" flush actions={<PendingAction label="Record dispatch" endpoint="POST /shipments" />}>
        <ShipmentTable rows={outgoing} name={idx.name} caption="Retailer transfers" />
      </Card>
      <RecentActivity actor={p.id} />
    </>
  )
}

function RetailerView({ p }: { p: Participant }) {
  const idx = useParticipantIndex()
  const sh = useShipments({ participantId: p.id, pageSize: 50 })
  const incoming = (sh.data?.items ?? []).filter((s) => s.toId === p.id)
  return (
    <>
      <div className="grid grid--stats">
        <Stat label="Incoming deliveries" value={incoming.length} />
        <Stat label="Cartons in stock" value={fmtNum(p.inventory?.cartons)} />
        <Stat label="Packages in stock" value={fmtNum(p.inventory?.packages)} />
      </div>
      <Card title="Incoming stock" flush actions={<PendingAction label="Confirm carton receipt" endpoint="POST /shipments/:id/receipt" />}>
        {sh.isPending ? <LoadingBlock /> : <ShipmentTable rows={incoming} name={idx.name} caption="Incoming stock" />}
      </Card>
      <div className="grid grid--2">
        <Identity p={p} />
        <Card title="Carton and package verification">
          <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
            Check any package in your stock against its recorded journey and proof.
          </p>
          <Link className="ibtn ibtn--primary" to="/app/packages">
            Verify a package
          </Link>
        </Card>
        <Card title="Suspicious product reporting">
          <p className="small muted" style={{ marginBottom: 'var(--sp-3)' }}>
            Report stock that scans as suspicious or looks tampered. {isDemo ? 'In demo mode reports stay in this browser.' : 'Reports go to the Milk Chain investigation queue.'}
          </p>
          <PendingAction label="Report suspicious stock" endpoint="POST /retail-reports" />
        </Card>
      </div>
      <RecentActivity actor={p.id} />
    </>
  )
}

function AuthorityDashboard() {
  return (
    <>
      <PageHeader eyebrow="Food safety" title="Authority dashboard" desc="Your work queue. Agent recommendations need a human decision before anything happens." />
      <div className="grid grid--3">
        {[
          { to: '/app/overview', t: 'Intelligence overview', d: 'Duplicate identities, complaints and clusters.' },
          { to: '/app/investigations', t: 'Investigations', d: 'Cases from the Master Investigation Agent.' },
          { to: '/app/governance', t: 'Pending approvals', d: 'Approve or reject proposed actions with your wallet.' },
          { to: '/app/network', t: 'Network map', d: 'Participants, shipments and risk clusters.' },
          { to: '/app/agents', t: 'Agent directory', d: 'ENS identities of Milk Chain agents.' },
          { to: '/app/activity', t: 'Activity explorer', d: 'On-chain and off-chain records, clearly separated.' },
        ].map((x) => (
          <Link key={x.to} to={x.to} className="card dash-link">
            <span className="card__title">{x.t}</span>
            <span className="small muted">{x.d}</span>
          </Link>
        ))}
      </div>
    </>
  )
}
