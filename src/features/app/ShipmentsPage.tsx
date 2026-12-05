import { useState } from 'react'
import { Card, Chips, ErrorState, LoadingBlock, PageHeader, Pager } from '../../components/ui'
import type { Shipment } from '../../services/api/schemas'
import { useShipments } from '../../services/queries'
import { useParticipantIndex } from './common'
import { ShipmentTable } from './DashboardPage'

type F = 'all' | Shipment['status']

export default function ShipmentsPage() {
  const [status, setStatus] = useState<F>('all')
  const [page, setPage] = useState(1)
  const q = useShipments({ status: status === 'all' ? undefined : status, page, pageSize: 20 })
  const idx = useParticipantIndex()
  return (
    <>
      <PageHeader eyebrow="Distribution" title="Shipments" desc="Carton custody from processor to distributors and retailers. Discrepancies are where recorded and physical movement diverge." />
      <div className="toolbar">
        <Chips
          label="Shipment status"
          value={status}
          onChange={(v) => {
            setStatus(v)
            setPage(1)
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'in_transit', label: 'In transit' },
            { value: 'received', label: 'Received' },
            { value: 'discrepancy', label: 'Discrepancy' },
          ]}
        />
      </div>
      <Card flush>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            <ShipmentTable rows={q.data.items} name={idx.name} caption="Shipments" />
            <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  )
}
