import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, DataTable, ErrorState, LoadingBlock, PageHeader } from '../../components/ui'
import { fmtNum, ROLE_LABEL } from '../../lib/format'
import { useParticipants } from '../../services/queries'
import { RiskBadge, SimulatedNote } from './common'

export default function InventoryPage() {
  const q = useParticipants({ pageSize: 500 })
  const rows = (q.data?.items ?? []).filter((p) => p.inventory && ['processor', 'distributor', 'retailer'].includes(p.role))
  const chart = rows.filter((r) => r.role !== 'retailer').map((r) => ({ name: r.id, cartons: r.inventory!.cartons }))
  return (
    <>
      <PageHeader eyebrow="Distribution" title="Inventory" desc="Recorded stock held by each participant, as reported by the backend." />
      {q.isPending ? (
        <Card>
          <LoadingBlock />
        </Card>
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : (
        <div className="stack">
          <Card title="Cartons held by processor and distributors">
            <div style={{ height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={chart} margin={{ left: -10 }}>
                  <CartesianGrid stroke="rgba(16,28,54,0.08)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="cartons" fill="#1546D9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card flush>
            <DataTable
              caption="Inventory by participant"
              rows={rows}
              rowKey={(p) => p.id}
              columns={[
                { key: 'n', header: 'Participant', render: (p) => <strong>{p.name}</strong> },
                { key: 'r', header: 'Role', render: (p) => ROLE_LABEL[p.role] },
                { key: 'a', header: 'Area', render: (p) => p.location.area },
                { key: 'c', header: 'Cartons', render: (p) => fmtNum(p.inventory!.cartons), className: 'num' },
                { key: 'p', header: 'Packages', render: (p) => fmtNum(p.inventory!.packages), className: 'num' },
                { key: 'b', header: 'Batches', render: (p) => p.relatedBatchIds.join(', ') || '—' },
                { key: 'k', header: 'Risk', render: (p) => <RiskBadge risk={p.risk} /> },
              ]}
            />
          </Card>
          <SimulatedNote />
        </div>
      )}
    </>
  )
}
