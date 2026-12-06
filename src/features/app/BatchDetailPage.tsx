import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { IconBox, IconCheck } from '../../components/Icons'
import { ProvenanceTag, TransactionLink } from '../../components/proof/Proof'
import { Badge, Card, Chips, ErrorState, KV, LoadingBlock, Notice, PageHeader } from '../../components/ui'
import { isDemo } from '../../config/env'
import { fmtDateTime, fmtNum } from '../../lib/format'
import type { LotCarton } from '../../services/api/schemas'
import { useBatches, useLot, useLotCartons, useQualityTests } from '../../services/queries'
import { emitGuide } from '../guide/events'
import { DEFAULT_PACKAGE, tour } from '../guide/store'
import { StatusBadge, useParticipantIndex } from './common'

/**
 * Production batch (lot) detail: input milk, lab evidence, production authorisation,
 * serialised package identities and their carton. Milk batch IDs (MB-…) show the milk batch view.
 */
export default function BatchDetailPage() {
  const { batchId = '' } = useParams()
  return batchId.startsWith('MB-') ? <MilkBatchView id={batchId} /> : <LotView id={batchId} />
}

function LotView({ id }: { id: string }) {
  const lot = useLot(id)
  const idx = useParticipantIndex()
  const inputs = useBatches({ pageSize: 100 })
  const tests = useQualityTests({ pageSize: 100 })
  // the tour's package is a demo identity; live lots start at their first carton instead
  const [focus] = useState<string | null>(() => (isDemo ? tour.get().packageId || DEFAULT_PACKAGE : null))
  const [page, setPage] = useState<'focus' | number>(() => (focus ? 'focus' : 1))
  const cartons = useLotCartons(id, page === 'focus' && focus ? { pageSize: 3, aroundPackageId: focus } : { pageSize: 3, page: page === 'focus' ? 1 : page })
  const [selected, setSelected] = useState<string | null>(null)

  if (lot.isPending)
    return (
      <Card>
        <LoadingBlock rows={6} />
      </Card>
    )
  if (lot.isError)
    return (
      <Card>
        <ErrorState error={lot.error} onRetry={() => lot.refetch()} />
      </Card>
    )

  const l = lot.data
  const inBatches = (inputs.data?.items ?? []).filter((b) => l.inputBatchIds.includes(b.id))
  const inTests = (tests.data?.items ?? []).filter((t) => l.inputBatchIds.includes(t.batchId))
  const choose = (pkg: string, carton: LotCarton) => {
    setSelected(pkg)
    emitGuide('package-selected', { packageId: pkg, cartonId: carton.cartonId, lotId: l.id })
  }

  return (
    <>
      <PageHeader
        eyebrow="Production batch"
        title={`${l.id} · ${l.productName}`}
        desc={`${idx.name(l.processorId)} · produced ${fmtDateTime(l.producedAt)}`}
        actions={
          <>
            <ProvenanceTag value={l.provenance} />
            <Link className="ibtn" to="/app/lots">
              All lots
            </Link>
          </>
        }
      />
      <div className="grid grid--2">
        <Card title="Batch summary" mooTarget="batch-summary">
          <KV
            items={[
              ['Production batch', <span className="mono">{l.id}</span>],
              ['Processor', idx.name(l.processorId)],
              ['Product', l.productName],
              ['Package identities', fmtNum(l.reconciliation.identitiesIssued)],
              ['Cartons', `${fmtNum(l.cartonCount)} (${Math.round(l.packageCount / l.cartonCount)} packages each)`],
              ['Input milk batches', inBatches.map((b) => `${b.id} (${fmtNum(b.volumeLitres)} L, ${idx.name(b.collectionCentreId)})`).join('; ') || l.inputBatchIds.join(', ')],
            ]}
          />
        </Card>
        <Card title="Lab evidence and production authorisation" mooTarget="lab-evidence">
          <ul className="small stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 'var(--sp-2)' }}>
            {inTests.map((t) => {
              const fail = t.parameters.some((p) => p.result === 'fail')
              return (
                <li key={t.id} className="row" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <span className="mono">{t.id}</span> <span className="muted">· {t.batchId} · {t.lab}</span>
                  </span>
                  <Badge tone={fail ? 'red' : 'green'}>{fail ? 'Outside limits' : 'Within recorded limits'}</Badge>
                </li>
              )
            })}
          </ul>
          <h3 className="card__title" style={{ margin: 'var(--sp-4) 0 var(--sp-2)' }}>
            Production authorisation
          </h3>
          <KV
            items={[
              ['Authorised by', `${idx.name(l.processorId)} (processor.milkchain.eth)`],
              ['Batches accepted', `${inBatches.filter((b) => b.status === 'accepted').length} of ${l.inputBatchIds.length}`],
              ['Identities issued vs expected', `${fmtNum(l.reconciliation.identitiesIssued)} / ${fmtNum(l.reconciliation.expectedPackages)}`],
              ['Batch-root commitment', l.commitment ? <TransactionLink chainRef={l.commitment} /> : l.provenance === 'demo' ? 'Demo · not on-chain' : 'Not committed yet'],
            ]}
          />
        </Card>
      </div>

      <Card
        title="Package serial generation and carton relationships"
        sub="Each consumer package has its own identity; distributors handle them as cartons."
        mooTarget="carton-assembly"
        actions={
          <Chips
            label="Cartons"
            value={page === 'focus' ? 'focus' : String(page)}
            onChange={(v) => setPage(v === 'focus' ? 'focus' : Number(v))}
            options={[...(focus ? [{ value: 'focus', label: 'Carton with our package' }] : []), { value: '1', label: 'First cartons' }]}
          />
        }
        className="batch-cartons"
      >
        {cartons.isPending ? (
          <LoadingBlock rows={3} />
        ) : cartons.isError ? (
          <ErrorState error={cartons.error} compact />
        ) : (
          <div className="cartons" data-moo-target="package-list">
            {cartons.data.items.map((c, ci) => (
              <CartonAssembly key={c.cartonId} c={c} delay={ci * 0.25} selected={selected} onPick={(p) => choose(p, c)} />
            ))}
          </div>
        )}
        <AnimatePresence>
          {selected && (
            <motion.div className="pick" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <IconCheck width={16} height={16} />
              <span>
                <strong className="mono">{selected}</strong> belongs to production batch <strong className="mono">{l.id}</strong>
                {(() => {
                  const c = cartons.data?.items.find((x) => x.packageIds.includes(selected))
                  return c ? (
                    <>
                      {' '}
                      via carton <span className="mono">{c.cartonId}</span>
                      {c.shipmentId ? <> on shipment <span className="mono">{c.shipmentId}</span></> : null}.
                    </>
                  ) : (
                    '.'
                  )
                })()}
              </span>
              <Link className="ibtn" to={`/verify/${selected}`}>
                Verify this package
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      {l.provenance === 'demo' && <Notice tone="info">Demo identities. In live mode cartons and package identities come from GET /lots/:id/cartons.</Notice>}
    </>
  )
}

/** Package chips fly into their carton; selecting one picks the package the story follows. */
function CartonAssembly({ c, delay, selected, onPick }: { c: LotCarton; delay: number; selected: string | null; onPick: (p: string) => void }) {
  const [packed, setPacked] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setPacked(true), 700 + delay * 1000)
    return () => clearTimeout(t)
  }, [delay, c.cartonId])
  return (
    <section className={`carton ${packed ? 'is-packed' : ''}`} aria-label={`Carton ${c.cartonId}`}>
      <header className="carton__head">
        <IconBox width={18} height={18} />
        <span className="mono">{c.cartonId}</span>
        <span className="small muted">{c.packageIds.length} packages</span>
        {c.shipmentId && <span className="small muted">· {c.shipmentId}</span>}
      </header>
      <ul className="carton__grid">
        {c.packageIds.map((p, i) => (
          <motion.li
            key={p}
            initial={{ opacity: 0, x: (i % 6) * 12 - 30, y: -40 - (i % 4) * 10, rotate: (i % 5) * 6 - 12 }}
            animate={packed ? { opacity: 1, x: 0, y: 0, rotate: 0 } : { opacity: 0.6 }}
            transition={{ type: 'spring', stiffness: 220, damping: 22, delay: packed ? i * 0.025 : 0 }}
          >
            <button className={`pkg ${selected === p ? 'is-on' : ''}`} onClick={() => onPick(p)} aria-pressed={selected === p}>
              {p.replace('MC-PKG-', '')}
              <span className="visually-hidden"> package {p}</span>
            </button>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

function MilkBatchView({ id }: { id: string }) {
  const idx = useParticipantIndex()
  const b = useBatches({ pageSize: 100 })
  const t = useQualityTests({ batchId: id })
  const batch = b.data?.items.find((x) => x.id === id)
  if (b.isPending)
    return (
      <Card>
        <LoadingBlock />
      </Card>
    )
  if (!batch)
    return (
      <Card>
        <ErrorState error={b.error ?? new Error('Batch not found')} />
      </Card>
    )
  return (
    <>
      <PageHeader eyebrow="Milk batch" title={batch.id} desc={`${idx.name(batch.collectionCentreId)} · ${fmtDateTime(batch.collectedAt)}`} actions={<StatusBadge status={batch.status} />} />
      <div className="grid grid--2">
        <Card title="Batch" mooTarget="batch-summary">
          <KV items={[['Farmers', batch.farmerIds.map(idx.name).join(', ')], ['Volume', `${fmtNum(batch.volumeLitres)} L`], ['Collection centre', idx.name(batch.collectionCentreId)]]} />
        </Card>
        <Card title="Lab evidence" mooTarget="lab-evidence">
          <KV items={(t.data?.items ?? []).flatMap((x) => x.parameters.map((p) => [`${x.id} · ${p.name}`, `${p.value}${p.limit ? ` (${p.limit})` : ''}`] as [string, string]))} />
        </Card>
      </div>
    </>
  )
}
