import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { IconSearch } from '../../components/Icons'
import { buildIndicators, Indicators, ProofDetails } from '../../components/proof/Proof'
import { Badge, Card, ErrorState, KV, LoadingBlock, PageHeader } from '../../components/ui'
import { JourneyTimeline } from '../../components/verification/JourneyTimeline'
import { isDemo } from '../../config/env'
import { useProofCheck } from '../../hooks/useProofCheck'
import { fmtDate } from '../../lib/format'
import { parseQrPayload } from '../../lib/qrPayload'
import type { Verification } from '../../services/api/schemas'
import { useVerification } from '../../services/queries'
import { LEVEL_TONE, STATUS } from '../consumer/status'
import { PackPreview } from './PackPreview'

const DEMO_IDS = [
  ['MC-PKG-008912', 'verified'],
  ['MC-PKG-004417', 'copied'],
  ['MC-PKG-013377', 'revoked'],
] as const

// Identities in the backend's deterministic Bengaluru simulation (docs/API.md "Simulation"):
// genuine packs from the on-chain-committed lot MC-BLR-2026-001, and one copied identity.
const LIVE_IDS = [
  ['MC-PKG-000002', 'genuine'],
  ['MC-PKG-000004', 'genuine'],
  ['MC-PKG-000005', 'genuine'],
  ['MC-PKG-000006', 'genuine'],
  ['MC-PKG-000008', 'genuine'],
  ['MC-PKG-000003', 'copied identity'],
] as const

export default function PackagesPage() {
  const [params, setParams] = useSearchParams()
  const id = params.get('id') ?? ''
  // a backend-issued QR token, kept only when the person pasted a full verification link
  const token = params.get('t')
  const [input, setInput] = useState(id)
  const [err, setErr] = useState<string | null>(null)
  const q = useVerification(id || undefined, token)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseQrPayload(input)
    if (!p.ok) return setErr(`Enter a valid package ID, such as ${isDemo ? 'MC-PKG-008912' : 'MC-PKG-000003'}, or a Milk Chain verification link.`)
    setErr(null)
    setParams(p.token ? { id: p.packageId, t: p.token } : { id: p.packageId })
  }

  return (
    <>
      <PageHeader eyebrow="Production" title="Package Identity" desc="Look up any package identity: status, recorded custody, and its cryptographic proof." />
      <Card>
        <form className="row" onSubmit={submit} noValidate>
          <label className="search" style={{ flex: 1 }}>
            <IconSearch width={16} height={16} />
            <span className="visually-hidden">Package ID</span>
            <input className="input mono" value={input} onChange={(e) => setInput(e.target.value)} placeholder="MC-PKG-008912" aria-invalid={!!err || undefined} />
          </label>
          <button className="ibtn ibtn--primary" type="submit">
            Look up
          </button>
        </form>
        {err && (
          <p className="field__error" role="alert" style={{ marginTop: 6 }}>
            {err}
          </p>
        )}
        {(
          <p className="field__hint" style={{ marginTop: 6 }}>
            {isDemo ? 'Demo identities:' : 'Identities in the live simulation:'}{' '}
            {(isDemo ? DEMO_IDS : LIVE_IDS).map(([pid, label], i) => (
              <span key={pid}>
                {i > 0 && ', '}
                <button type="button" className="linklike mono" onClick={() => {
                    setInput(pid)
                    setErr(null)
                    setParams({ id: pid })
                  }}>
                  {pid}
                </button>{' '}
                ({label})
              </span>
            ))}
            .
          </p>
        )}
      </Card>
      <div style={{ marginTop: 'var(--sp-4)' }}>
        {!id ? null : q.isPending ? (
          <Card>
            <LoadingBlock />
          </Card>
        ) : q.isError ? (
          <Card>
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          </Card>
        ) : (
          <PackageResult v={q.data} token={token} />
        )}
      </div>
    </>
  )
}

function PackageResult({ v, token }: { v: Verification; token: string | null }) {
  const r = useProofCheck(v)
  const s = STATUS[v.status]
  return (
    <div className="stack">
      <PackPreview v={v} token={token} />
    <div className="grid grid--2">
      <Card title={<span className="mono">{v.packageId}</span>} actions={<Badge tone={LEVEL_TONE[s.level]} dot>{s.title}</Badge>}>
        {v.statusReasons.map((x) => (
          <p key={x} className="small" style={{ marginBottom: 'var(--sp-2)' }}>
            {x}
          </p>
        ))}
        <KV
          items={[
            ['Product', v.product ? `${v.product.name} · ${v.product.sizeMl} ml` : '—'],
            ['Processor', v.product?.processorName ?? '—'],
            ['Lot', v.lotId ?? '—'],
            ['Carton', v.cartonId ?? '—'],
            ['Recorded retailer', v.retailer ? `${v.retailer.name}, ${v.retailer.area}` : '—'],
            ['Manufactured / best before', v.product ? `${fmtDate(v.product.manufacturedAt)} / ${fmtDate(v.product.expiresAt)}` : '—'],
            ['Duplicate scans', v.duplicateAssessment ? `${v.duplicateAssessment.scanCount} scans in ${v.duplicateAssessment.distinctLocations} locations` : '—'],
          ]}
        />
        <h3 className="card__title" style={{ margin: 'var(--sp-5) 0 var(--sp-2)' }}>
          Checks
        </h3>
        <Indicators rows={buildIndicators(v, r)} />
      </Card>
      <div className="stack">
        <Card title="Custody journey">
          <JourneyTimeline events={v.journey} warnFrom={v.status === 'suspicious' ? 'consumer' : null} />
        </Card>
        <Card title="Proof details">
          <ProofDetails v={v} r={r} />
        </Card>
      </div>
    </div>
    </div>
  )
}
