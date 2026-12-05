import { useState } from 'react'
import { ProvenanceTag } from '../../components/proof/Proof'
import { Badge, Card, DataTable, Drawer, ErrorState, KV, LoadingBlock, PageHeader, Pager } from '../../components/ui'
import { fmtDateTime, fmtNum } from '../../lib/format'
import type { MilkBatch } from '../../services/api/schemas'
import { useBatches, useQualityTests } from '../../services/queries'
import { StatusBadge, useParticipantIndex } from './common'

export default function BatchesPage() {
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<MilkBatch | null>(null)
  const q = useBatches({ page, pageSize: 20 })
  const idx = useParticipantIndex()

  return (
    <>
      <PageHeader eyebrow="Production" title="Milk Batches" desc="Pooled milk from farmers, recorded at collection centres, with the test evidence attached to each batch." />
      <Card flush>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            <DataTable
              caption="Milk batches"
              rows={q.data.items}
              rowKey={(b) => b.id}
              onRowClick={setSel}
              columns={[
                { key: 'id', header: 'Batch', render: (b) => <span className="mono row-link">{b.id}</span> },
                { key: 'cc', header: 'Collection centre', render: (b) => idx.name(b.collectionCentreId) },
                { key: 'f', header: 'Farmers', render: (b) => b.farmerIds.map(idx.name).join(', ') },
                { key: 'v', header: 'Volume', render: (b) => `${fmtNum(b.volumeLitres)} L`, className: 'num' },
                { key: 'at', header: 'Collected', render: (b) => fmtDateTime(b.collectedAt), className: 'nowrap' },
                { key: 't', header: 'Tests', render: (b) => b.testIds.length || <span className="muted">None yet</span>, className: 'num' },
                { key: 's', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
                { key: 'p', header: 'Record', render: (b) => <ProvenanceTag value={b.provenance} /> },
              ]}
            />
            <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <BatchDrawer batch={sel} onClose={() => setSel(null)} name={idx.name} />
    </>
  )
}

function BatchDrawer({ batch, onClose, name }: { batch: MilkBatch | null; onClose: () => void; name: (id: string) => string }) {
  const t = useQualityTests({ batchId: batch?.id })
  return (
    <Drawer open={!!batch} onClose={onClose} title={batch?.id ?? ''}>
      {batch && (
        <>
          <KV
            items={[
              ['Collection centre', name(batch.collectionCentreId)],
              ['Farmers', batch.farmerIds.map(name).join(', ')],
              ['Volume', `${fmtNum(batch.volumeLitres)} L`],
              ['Collected', fmtDateTime(batch.collectedAt)],
              ['Status', <StatusBadge status={batch.status} />],
            ]}
          />
          <h3 className="card__title">Quality-test evidence</h3>
          {t.isPending ? (
            <LoadingBlock rows={3} />
          ) : t.data?.items.length ? (
            t.data.items.map((x) => (
              <Card key={x.id} muted title={<span className="mono">{x.id}</span>} sub={`${x.lab} · ${fmtDateTime(x.testedAt)}`} actions={<ProvenanceTag value={x.provenance} />}>
                <KV items={x.parameters.map((p) => [p.name, <span>{p.value} {p.limit && <span className="muted">({p.limit})</span>} <Badge tone={p.result === 'pass' ? 'green' : p.result === 'fail' ? 'red' : 'neutral'}>{p.result === 'pass' ? 'Within' : p.result === 'fail' ? 'Outside' : 'Not tested'}</Badge></span>] as [string, React.ReactNode])} />
                {x.evidenceHash && <p className="small hash muted">Report hash {x.evidenceHash}</p>}
              </Card>
            ))
          ) : (
            <p className="small muted">No test recorded for this batch yet.</p>
          )}
        </>
      )}
    </Drawer>
  )
}
