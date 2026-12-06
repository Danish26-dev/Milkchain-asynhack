import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { Hash } from 'viem'
import { useTransaction } from 'wagmi'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, DataTable, Drawer, ErrorState, KV, LoadingBlock, Notice, PageHeader, Pager } from '../../components/ui'
import { appChain, chainName, publicClient } from '../../config/chain'
import { fmtDateTime, titleCase } from '../../lib/format'
import type { ActivityEvent, Provenance } from '../../services/api/schemas'
import { useActivity } from '../../services/queries'
import { StatusBadge } from './common'

const TYPES: ActivityEvent['type'][] = ['batch_commitment', 'production_event', 'merkle_root', 'supply_chain_event', 'investigation_proposal', 'human_approval', 'governance_execution']

/** A record is shown as a blockchain transaction only if it is provenance "onchain" AND carries a hash. */
const isTx = (a: ActivityEvent) => a.provenance === 'onchain' && !!a.chainRef

export default function ActivityPage() {
  const [type, setType] = useState<ActivityEvent['type'] | ''>('')
  const [prov, setProv] = useState<Provenance | ''>('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<ActivityEvent | null>(null)
  const q = useActivity({ type: type || undefined, provenance: prov || undefined, page, pageSize: 25 })

  return (
    <>
      <PageHeader eyebrow="Web3" title="On-chain Activity Explorer" desc="Batch commitments, production and supply-chain events, proposals, approvals and governance executions. Each row says what kind of record it is." />
      <div className="legend-row">
        <ProvenanceTag value="onchain" /> <span className="small muted">blockchain transaction, re-checked against the chain</span>
        <ProvenanceTag value="signed" /> <span className="small muted">signed by a participant, not on-chain</span>
        <ProvenanceTag value="offchain" /> <span className="small muted">backend record only</span>
        <ProvenanceTag value="demo" /> <span className="small muted">simulated</span>
      </div>
      <div className="toolbar">
        <label className="visually-hidden" htmlFor="a-type">Event type</label>
        <select id="a-type" className="select" value={type} onChange={(e) => (setType(e.target.value as typeof type), setPage(1))}>
          <option value="">All event types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {titleCase(t)}
            </option>
          ))}
        </select>
        <label className="visually-hidden" htmlFor="a-prov">Record type</label>
        <select id="a-prov" className="select" value={prov} onChange={(e) => (setProv(e.target.value as typeof prov), setPage(1))}>
          <option value="">All record types</option>
          <option value="onchain">On-chain</option>
          <option value="signed">Signed</option>
          <option value="offchain">Off-chain</option>
          <option value="demo">Simulated demo</option>
        </select>
      </div>
      <Card flush>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            <DataTable
              caption="Activity"
              rows={q.data.items}
              rowKey={(a) => a.id}
              onRowClick={setSel}
              columns={[
                { key: 'e', header: 'Event', render: (a) => <span className="row-link">{a.title}</span> },
                { key: 't', header: 'Timestamp', render: (a) => fmtDateTime(a.at), className: 'nowrap' },
                { key: 'a', header: 'Actor', render: (a) => a.actor },
                { key: 'ens', header: 'ENS identity', render: (a) => (a.ensName ? <span className="mono small">{a.ensName}</span> : <span className="muted">—</span>) },
                { key: 'tx', header: 'Transaction hash', render: (a) => (isTx(a) ? <TransactionLink chainRef={a.chainRef} /> : <span className="small muted">Not a transaction</span>) },
                { key: 'n', header: 'Network', render: (a) => (a.chainRef && isTx(a) ? chainName(a.chainRef.chainId) : <span className="muted">Off-chain</span>) },
                { key: 's', header: 'Status', render: (a) => <ActivityStatus a={a} /> },
                { key: 'p', header: 'Record', render: (a) => <ProvenanceTag value={a.provenance} /> },
              ]}
            />
            <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <ActivityDrawer a={sel} onClose={() => setSel(null)} />
    </>
  )
}

function ActivityDrawer({ a, onClose }: { a: ActivityEvent | null; onClose: () => void }) {
  return (
    <Drawer open={!!a} onClose={onClose} title={a?.title ?? ''}>
      {a && (
        <>
          <div className="row">
            <ProvenanceTag value={a.provenance} />
            <ActivityStatus a={a} />
          </div>
          <KV
            items={[
              ['Event type', titleCase(a.type)],
              ['Timestamp', fmtDateTime(a.at)],
              ['Actor', a.actor],
              ['ENS identity', a.ensName ?? '—'],
              ...Object.entries(a.details).map(([k, v]) => [titleCase(k), v] as [string, string]),
            ]}
          />
          {isTx(a) ? (
            <TxDetails hash={a.chainRef!.txHash as Hash} chainId={a.chainRef!.chainId} expectRevert={isPolicyRefusal(a)} />
          ) : a.chainRef ? (
            <Notice tone="danger">This record carries a transaction hash but is not marked as on-chain. It is not presented as a blockchain transaction until the backend classifies it consistently.</Notice>
          ) : (
            <Notice tone="info">{a.provenance === 'demo' ? 'Simulated demonstration record. It is not on any blockchain.' : a.provenance === 'signed' ? 'Signed record. It has not been submitted on-chain.' : 'Off-chain record kept by the Milk Chain backend. It is not a blockchain transaction.'}</Notice>
          )}
        </>
      )}
    </Drawer>
  )
}

/** A governed-account refusal: mined and reverted on purpose. Not an error. */
const isPolicyRefusal = (a: ActivityEvent) => a.type === 'governance_execution' && a.status === 'failed' && /refus|reject/i.test(a.title)

function ActivityStatus({ a }: { a: ActivityEvent }) {
  return isPolicyRefusal(a) ? <Badge tone="yellow">Refused by policy</Badge> : <StatusBadge status={a.status} />
}

function TxDetails({ hash, chainId, expectRevert }: { hash: Hash; chainId: number; expectRevert?: boolean }) {
  const tx = useTransaction({ hash, chainId })
  // getTransactionReceipt returns reverted receipts; wagmi's wait hook throws on them
  const rc = useQuery({ queryKey: ['txReceipt', chainId, hash], enabled: chainId === appChain.id, staleTime: Infinity, retry: 2, queryFn: () => publicClient.getTransactionReceipt({ hash }) })
  const status = rc.data?.status
  return (
    <>
      <h3 className="card__title">Transaction (read from {chainName(chainId)})</h3>
      <KV
        items={[
          ['Hash', <TransactionLink chainRef={{ txHash: hash, chainId }} />],
          [
            'Status',
            rc.isPending ? (
              'Waiting for receipt…'
            ) : !rc.data ? (
              <Badge tone="yellow">Not found on chain</Badge>
            ) : expectRevert && status === 'reverted' ? (
              <Badge tone="neutral">Reverted, as the account policy requires</Badge>
            ) : (
              <Badge tone={status === 'success' ? 'green' : 'red'}>{status}</Badge>
            ),
          ],
          ['Block', rc.data?.blockNumber.toString() ?? '—'],
          ['From', tx.data?.from ? <span className="hash">{tx.data.from}</span> : '—'],
          ['To', tx.data?.to ? <span className="hash">{tx.data.to}</span> : '—'],
          ['Gas used', rc.data?.gasUsed.toString() ?? '—'],
        ]}
      />
    </>
  )
}
