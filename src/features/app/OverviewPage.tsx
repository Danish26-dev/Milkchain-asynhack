import { motion } from 'framer-motion'
import { Link } from 'react-router'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, DataTable, ErrorState, LoadingBlock, PageHeader, Stat } from '../../components/ui'
import { fmtDate, fmtNum } from '../../lib/format'
import { fadeUp, stagger } from '../../lib/motion'
import { useInvestigations, useOverview } from '../../services/queries'
import { RiskBadge, StatusBadge } from './common'

const C = { cobalt: '#1546D9', sun: '#F9B318', navy: '#101C36', red: '#C2341B', grid: 'rgba(16,28,54,0.08)', muted: '#4a5470' }
const axis = { tick: { fontSize: 12, fill: C.muted }, axisLine: false, tickLine: false }
const short = (d: string) => fmtDate(d).replace(/ \d{4}$/, '')

export default function OverviewPage() {
  const q = useOverview()
  const inv = useInvestigations({ pageSize: 5 })

  if (q.isPending)
    return (
      <>
        <PageHeader eyebrow="Food safety intelligence" title="Intelligence overview" />
        <Card>
          <LoadingBlock rows={6} />
        </Card>
      </>
    )
  if (q.isError)
    return (
      <>
        <PageHeader eyebrow="Food safety intelligence" title="Intelligence overview" />
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      </>
    )

  const o = q.data
  const m = o.metrics
  const demo = o.provenance === 'demo'
  const stats = [
    { label: 'Package verification events', value: fmtNum(m.verificationEvents) },
    { label: 'Registered product identities', value: fmtNum(m.registeredIdentities) },
    { label: 'Suspicious duplicate identities', value: fmtNum(m.suspiciousDuplicates), alert: m.suspiciousDuplicates > 0 },
    { label: 'Consumer complaints', value: fmtNum(m.complaints) },
    { label: 'Open investigations', value: fmtNum(m.openInvestigations) },
    { label: 'High-risk geographical clusters', value: fmtNum(m.highRiskClusters), alert: m.highRiskClusters > 0 },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Food safety intelligence"
        title="Intelligence overview"
        desc="Monitor, detect, investigate, review, act. Figures come from the Milk Chain backend."
        actions={demo ? <Badge tone="outline">Simulated demonstration data</Badge> : undefined}
      />

      <motion.div className="grid grid--stats" variants={stagger(0.06)} initial="hidden" animate="show">
        {stats.map((s) => (
          <motion.div key={s.label} variants={fadeUp}>
            <Stat {...s} />
          </motion.div>
        ))}
      </motion.div>

      <div className="grid grid--2" style={{ marginTop: 'var(--sp-4)' }}>
        <Card title="Duplicate identity activity" sub="Daily scans and duplicate-identity events">
          <Chart>
            <AreaChart data={o.duplicateActivity} margin={{ left: -12, right: 8 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="date" tickFormatter={short} {...axis} minTickGap={24} />
              <YAxis yAxisId="s" {...axis} />
              <YAxis yAxisId="d" orientation="right" {...axis} allowDecimals={false} />
              <Tooltip labelFormatter={(d) => fmtDate(String(d))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area yAxisId="s" type="monotone" dataKey="scans" name="Scans" stroke={C.cobalt} fill={C.cobalt} fillOpacity={0.12} strokeWidth={2} />
              <Line yAxisId="d" type="monotone" dataKey="duplicates" name="Duplicates" stroke={C.red} strokeWidth={2.5} dot={false} />
            </AreaChart>
          </Chart>
        </Card>
        <Card title="Consumer complaints by region">
          <Chart>
            <BarChart data={o.complaintsByRegion} layout="vertical" margin={{ left: 12, right: 16 }}>
              <CartesianGrid stroke={C.grid} horizontal={false} />
              <XAxis type="number" {...axis} allowDecimals={false} />
              <YAxis type="category" dataKey="region" {...axis} width={90} />
              <Tooltip />
              <Bar dataKey="complaints" name="Complaints" fill={C.sun} radius={[0, 6, 6, 0]} />
            </BarChart>
          </Chart>
        </Card>
        <Card title="Suspicious distribution events" sub="Custody records inconsistent with scans">
          <Chart>
            <LineChart data={o.suspiciousDistribution} margin={{ left: -12, right: 8 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="date" tickFormatter={short} {...axis} minTickGap={24} />
              <YAxis {...axis} allowDecimals={false} />
              <Tooltip labelFormatter={(d) => fmtDate(String(d))} />
              <Line type="stepAfter" dataKey="events" name="Events" stroke={C.navy} strokeWidth={2.5} dot={false} />
            </LineChart>
          </Chart>
        </Card>
        <Card title="Investigation status">
          <Chart>
            <PieChart>
              <Pie data={o.investigationStatus} dataKey="count" nameKey="status" innerRadius="55%" outerRadius="85%" paddingAngle={3}>
                {o.investigationStatus.map((_, i) => (
                  <Cell key={i} fill={[C.sun, C.cobalt, '#17845a', C.navy][i % 4]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </Chart>
        </Card>
        <Card title="Retailer anomaly clusters" flush>
          <DataTable
            caption="Retailer anomaly clusters"
            rows={o.retailerClusters}
            rowKey={(r) => r.retailerId}
            columns={[
              { key: 'n', header: 'Retailer', render: (r) => <strong>{r.name}</strong> },
              { key: 'a', header: 'Area', render: (r) => r.area },
              { key: 'x', header: 'Anomalies', render: (r) => <span className={r.anomalies >= 3 ? 'risk-high' : ''}>{r.anomalies}</span>, className: 'num' },
              { key: 'c', header: 'Complaints', render: (r) => r.complaints, className: 'num' },
            ]}
          />
        </Card>
        <Card title="Related production batches">
          <Chart h={220}>
            <BarChart data={o.relatedBatches} margin={{ left: -12, right: 8 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="batchId" {...axis} tickFormatter={(v: string) => v.replace('MC-BLR-', '')} />
              <YAxis {...axis} allowDecimals={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="cases" name="Cases" fill={C.cobalt} radius={[6, 6, 0, 0]} />
              <Bar dataKey="duplicates" name="Duplicate events" fill={C.red} radius={[6, 6, 0, 0]} />
            </BarChart>
          </Chart>
        </Card>
      </div>

      <Card title="Latest investigations" flush actions={<Link to="/app/investigations" className="ibtn">All cases</Link>} className="" as="section">
        {inv.data && (
          <DataTable
            caption="Latest investigations"
            rows={inv.data.items}
            rowKey={(i) => i.caseId}
            columns={[
              { key: 'id', header: 'Case', render: (i) => <Link className="row-link mono" to={`/app/investigations/${i.caseId}`}>{i.caseId}</Link> },
              { key: 't', header: 'Summary', render: (i) => i.title },
              { key: 'r', header: 'Risk', render: (i) => <RiskBadge risk={i.risk} /> },
              { key: 's', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
            ]}
          />
        )}
      </Card>
      <p className="sim-note">{demo ? 'All figures are synthetic demonstration data. They are not real-world incident statistics.' : 'Figures are as reported by the Milk Chain backend.'}</p>
    </>
  )
}

function Chart({ children, h = 260 }: { children: React.ReactElement; h?: number }) {
  return (
    <div style={{ height: h }}>
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  )
}
