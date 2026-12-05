import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Hex } from 'viem'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, Drawer, ErrorState, KV, LoadingBlock, Notice, PageHeader } from '../../components/ui'
import { appChain, publicClient } from '../../config/chain'
import { contracts } from '../../config/contracts'
import { fmtDateTime, fmtNum, shortHex } from '../../lib/format'
import type { ProductionLot } from '../../services/api/schemas'
import { useLots } from '../../services/queries'
import { useParticipantIndex } from './common'

export default function LotsPage() {
  const q = useLots({ pageSize: 50 })
  const idx = useParticipantIndex()
  const [sel, setSel] = useState<ProductionLot | null>(null)

  return (
    <>
      <PageHeader eyebrow="Production" title="Production Lots" desc="Lots created by the processor, the package identities issued for each, and their batch-root commitments." />
      <Card flush>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <DataTable
            caption="Production lots"
            rows={q.data.items}
            rowKey={(l) => l.id}
            onRowClick={setSel}
            columns={[
              { key: 'id', header: 'Lot', render: (l) => <span className="mono row-link">{l.id}</span> },
              { key: 'pr', header: 'Processor', render: (l) => idx.name(l.processorId) },
              { key: 'p', header: 'Product', render: (l) => l.productName },
              { key: 'at', header: 'Produced', render: (l) => fmtDateTime(l.producedAt), className: 'nowrap' },
              { key: 'pk', header: 'Packages', render: (l) => fmtNum(l.packageCount), className: 'num' },
              { key: 'ct', header: 'Cartons', render: (l) => fmtNum(l.cartonCount), className: 'num' },
              { key: 'rc', header: 'Reconciled', render: (l) => (l.reconciliation.identitiesIssued === l.reconciliation.expectedPackages ? <Badge tone="green">Identities match</Badge> : <Badge tone="red">Mismatch</Badge>) },
              { key: 'c', header: 'Commitment', render: (l) => (l.commitment ? <TransactionLink chainRef={l.commitment} /> : <ProvenanceTag value={l.provenance} />) },
            ]}
          />
        )}
      </Card>
      <LotDrawer lot={sel} onClose={() => setSel(null)} name={idx.name} />
    </>
  )
}

function LotDrawer({ lot, onClose, name }: { lot: ProductionLot | null; onClose: () => void; name: (id: string) => string }) {
  const reg = contracts.batchRegistry
  const root = useQuery({
    queryKey: ['batchRoot', reg?.address, lot?.id],
    enabled: !!reg && !!lot,
    queryFn: async () => (await publicClient.readContract({ ...reg!, functionName: 'batchRoot', args: [lot!.id] })) as Hex,
  })
  return (
    <Drawer open={!!lot} onClose={onClose} title={lot?.id ?? ''}>
      {lot && (
        <>
          <KV
            items={[
              ['Processor', name(lot.processorId)],
              ['Product', lot.productName],
              ['Produced', fmtDateTime(lot.producedAt)],
              ['Input batches', lot.inputBatchIds.join(', ')],
              ['Packages', fmtNum(lot.packageCount)],
              ['Cartons', `${fmtNum(lot.cartonCount)} (${Math.round(lot.packageCount / lot.cartonCount)} packages each)`],
            ]}
          />
          <h3 className="card__title">Reconciliation</h3>
          <KV
            items={[
              ['Expected packages', fmtNum(lot.reconciliation.expectedPackages)],
              ['Identities issued', fmtNum(lot.reconciliation.identitiesIssued)],
              ['Shipped', fmtNum(lot.reconciliation.shipped)],
              ['At processor', fmtNum(lot.reconciliation.identitiesIssued - lot.reconciliation.shipped)],
            ]}
          />
          <h3 className="card__title">Batch-root commitment</h3>
          <KV
            items={[
              ['Root (backend)', lot.merkleRoot ? <span className="hash">{shortHex(lot.merkleRoot, 10)}</span> : 'Not provided'],
              ['Commitment transaction', <TransactionLink chainRef={lot.commitment} fallback="None" />],
              [
                `Root read from ${appChain.name}`,
                !reg ? 'Registry contract not configured' : root.isPending ? 'Reading…' : root.isError ? 'Could not read' : <span className="hash">{shortHex(root.data!, 10)}</span>,
              ],
            ]}
          />
          {!reg && <Notice tone="info">The on-chain root is read directly from the batch registry once Omkar supplies its address (VITE_BATCH_REGISTRY_ADDRESS). Until then the commitment cannot be checked from this app.</Notice>}
          {lot.provenance === 'demo' && <Notice tone="info">Demo lot. No commitment exists on any chain.</Notice>}
          <Link className="ibtn ibtn--primary" to={`/app/batches/${lot.id}`}>
            Open production batch and cartons
          </Link>
        </>
      )}
    </Drawer>
  )
}
