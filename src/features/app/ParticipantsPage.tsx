import { useMemo, useState } from 'react'
import { Badge, Card, DataTable, ErrorState, LoadingBlock, PageHeader } from '../../components/ui'
import { IconSearch } from '../../components/Icons'
import { fmtNum, ROLE_LABEL } from '../../lib/format'
import type { Role } from '../../services/api/schemas'
import { useParticipants } from '../../services/queries'
import { RiskBadge, SimulatedNote } from './common'
import { ParticipantDrawer } from './NetworkPage'

export default function ParticipantsPage({ fixedRole, title = 'Participants', desc }: { fixedRole?: Role; title?: string; desc?: string }) {
  const [role, setRole] = useState<Role | ''>(fixedRole ?? '')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const data = useParticipants({ role: role || undefined, pageSize: 500 })
  const rows = useMemo(() => (data.data?.items ?? []).filter((p) => !q || `${p.id} ${p.name} ${p.location.area} ${p.ensName ?? ''}`.toLowerCase().includes(q.toLowerCase())), [data.data, q])

  return (
    <>
      <PageHeader eyebrow="Supply network" title={title} desc={desc ?? 'Every registered participant in the supply chain.'} />
      <div className="toolbar">
        <label className="search">
          <IconSearch width={16} height={16} />
          <span className="visually-hidden">Search participants</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, ID, area or ENS" />
        </label>
        {!fixedRole && (
          <>
            <label className="visually-hidden" htmlFor="p-role">Role</label>
            <select id="p-role" className="select" value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
              <option value="">All roles</option>
              {(['farmer', 'collection_centre', 'processor', 'distributor', 'retailer'] as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      <Card flush>
        {data.isPending ? (
          <LoadingBlock />
        ) : data.isError ? (
          <ErrorState error={data.error} onRetry={() => data.refetch()} />
        ) : (
          <DataTable
            caption={title}
            rows={rows}
            rowKey={(p) => p.id}
            onRowClick={(p) => setSel(p.id)}
            columns={[
              {
                key: 'n',
                header: 'Participant',
                render: (p) => (
                  <button className="row-link" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', textAlign: 'left' }} onClick={(e) => (e.stopPropagation(), setSel(p.id))}>
                    {p.name}
                  </button>
                ),
              },
              { key: 'id', header: 'ID', render: (p) => <span className="mono small">{p.id}</span> },
              { key: 'r', header: 'Role', render: (p) => ROLE_LABEL[p.role] },
              { key: 'a', header: 'Area', render: (p) => p.location.area },
              { key: 'ens', header: 'ENS', render: (p) => (p.ensName ? <span className="mono small">{p.ensName}</span> : <span className="muted">—</span>) },
              { key: 'inv', header: 'Inventory (packages)', render: (p) => fmtNum(p.inventory?.packages), className: 'num' },
              { key: 'risk', header: 'Risk', render: (p) => <RiskBadge risk={p.risk} /> },
              { key: 'sim', header: '', render: (p) => p.simulated && <Badge tone="outline">Simulated</Badge> },
            ]}
          />
        )}
      </Card>
      <SimulatedNote />
      <ParticipantDrawer participant={data.data?.items.find((p) => p.id === sel) ?? null} onClose={() => setSel(null)} />
    </>
  )
}
