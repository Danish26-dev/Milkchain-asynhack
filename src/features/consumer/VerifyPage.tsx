import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import '../../components/Button.css'
import { IconAlert, IconCamera, IconCheck, IconClose } from '../../components/Icons'
import { buildIndicators, Indicators, ProofDetails, ProvenanceTag } from '../../components/proof/Proof'
import { ErrorState, KV, Skeleton } from '../../components/ui'
import { JourneyTimeline } from '../../components/verification/JourneyTimeline'
import { useOnline } from '../../hooks/useOnline'
import { useProofCheck } from '../../hooks/useProofCheck'
import { fmtDate, fmtDateTime, relativeTime } from '../../lib/format'
import { ease } from '../../lib/motion'
import { normalisePackageId } from '../../lib/qrPayload'
import type { QualityTest, Verification } from '../../services/api/schemas'
import { scans } from '../../services/db'
import { useVerification } from '../../services/queries'
import { STATUS } from './status'
import { env, isDemo } from '../../config/env'
import { CounterfeitLab } from './CounterfeitLab'
import { ScanRecord } from './ScanRecord'
import './VerifyPage.css'

export default function VerifyPage() {
  const { packageId: raw = '' } = useParams()
  const packageId = normalisePackageId(raw)
  const [params] = useSearchParams()
  // the QR's security token, forwarded unchanged; never derived here
  const token = params.get('t')
  const q = useVerification(packageId, token)
  const online = useOnline()
  const [scannedAt] = useState(() => new Date().toISOString())

  useEffect(() => {
    if (q.data) scans.put({ packageId: q.data.packageId, status: q.data.status, productName: q.data.product ? `${q.data.product.name} — ${q.data.product.sizeMl >= 1000 ? `${q.data.product.sizeMl / 1000} L` : `${q.data.product.sizeMl} ml`}` : null, lotId: q.data.lotId, at: new Date().toISOString(), mode: env.mode })
  }, [q.data])

  if (q.isPending) return <VerifySkeleton id={packageId} />
  if (q.isError) return <Failed packageId={packageId} error={q.error} offline={!online} retry={() => q.refetch()} />
  return <Result v={q.data} scannedAt={scannedAt} token={token} />
}

const PATTERN: Record<'normal' | 'watch' | 'suspicious', { label: string; tone: string }> = {
  normal: { label: 'Normal scan pattern', tone: 'ok' },
  watch: { label: 'Unusual scan pattern, watched', tone: 'warn' },
  suspicious: { label: 'Suspicious scan pattern', tone: 'bad' },
}

function size(ml: number) {
  return ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`
}

function Result({ v, scannedAt, token }: { v: Verification; scannedAt: string; token: string | null }) {
  const s = STATUS[v.status]
  const proof = useProofCheck(v)
  const indicators = useMemo(() => buildIndicators(v, proof), [v, proof])
  const StatusIcon = s.level === 'green' ? IconCheck : s.level === 'yellow' ? IconAlert : IconClose

  return (
    <>
      <motion.section data-moo-target="verification-status" className={`vr-status vr-status--${s.level}`} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: ease.out }} aria-labelledby="vr-title" role="status">
        <span className="vr-status__icon" aria-hidden="true">
          <StatusIcon width={28} height={28} strokeWidth={2.4} />
        </span>
        <p className="vr-status__kicker mono">{v.packageId}</p>
        <h1 id="vr-title" className="vr-status__title">
          {s.title}
        </h1>
        {v.statusReasons.map((r) => (
          <p key={r} className="vr-status__reason">
            {r}
          </p>
        ))}
        {v.provenance === 'demo' && <span className="vr-status__demo">Demo data</span>}
      </motion.section>

      <ScanRecord packageId={v.packageId} token={token} />

      {v.duplicateAssessment && (
        <section className="card vr-pattern" aria-labelledby="vr-pattern-title" data-testid="scan-pattern">
          <h2 id="vr-pattern-title" className="card__title">
            Scan pattern for this identity
          </h2>
          <p className={`vr-scan__line vr-scan__line--${PATTERN[v.duplicateAssessment.assessment].tone}`}>
            <b>{PATTERN[v.duplicateAssessment.assessment].label}.</b> {v.duplicateAssessment.explanation}
          </p>
          <p className="small muted">
            {v.duplicateAssessment.scanCount} device{v.duplicateAssessment.scanCount === 1 ? '' : 's'} in {v.duplicateAssessment.distinctLocations} location{v.duplicateAssessment.distinctLocations === 1 ? '' : 's'}. Repeat visits from one phone count once. A pattern is a lead for investigators, not proof of counterfeiting.
          </p>
        </section>
      )}

      <p className="vr-disclaimer">
        <strong>A verified identity is not a purity test.</strong> It confirms this package’s recorded origin and journey. Laboratory results recorded for its batch are shown separately below.
      </p>

      {v.product && (
        <section className="card" aria-labelledby="vr-product" data-moo-target="package-identity">
          <h2 id="vr-product" className="card__title">
            {v.product.name} — {size(v.product.sizeMl)}
          </h2>
          <KV
            items={[
              ['Brand', v.product.brand],
              ['Processor', v.product.processorName],
              ['Package size', size(v.product.sizeMl)],
              ['Manufactured', fmtDate(v.product.manufacturedAt)],
              ['Best before', fmtDate(v.product.expiresAt)],
              ['Package ID', <span className="mono">{v.packageId}</span>],
              ['Production batch', <span className="mono">{v.lotId}</span>],
              ...(v.retailer ? ([['Recorded retailer', `${v.retailer.name}, ${v.retailer.area}`]] as [string, string][]) : []),
            ]}
          />
        </section>
      )}

      <div className="cx-actions">
        <Link to={`/consumer/complaints/new/${v.packageId}`} className={`btn ${s.level === 'green' ? 'btn--secondary' : 'btn--sun'}`}>
          <IconAlert width={18} height={18} />
          <span>{s.level === 'green' ? 'Something wrong? Report it' : 'Report this product'}</span>
        </Link>
      </div>

      {v.journey.length > 0 && (
        <section className="card" aria-labelledby="vr-journey" data-moo-target="journey-timeline">
          <h2 id="vr-journey" className="card__title">
            Recorded journey
          </h2>
          <p className="card__sub" style={{ marginBottom: 'var(--sp-3)' }}>
            Tap a step to see who recorded it and the evidence attached.
          </p>
          <JourneyTimeline events={v.journey} scannedAt={scannedAt} warnFrom={v.status === 'suspicious' ? 'consumer' : null} />
        </section>
      )}

      {v.tests.length > 0 && <TestEvidence tests={v.tests} />}

      {isDemo && (v.status === 'verified' || v.status === 'suspicious') && <CounterfeitLab packageId={v.packageId} />}

      <section className="card" aria-labelledby="vr-checks">
        <h2 id="vr-checks" className="card__title">
          Verification checks
        </h2>
        <p className="card__sub">Each check is independent. “On-chain verified” appears only after a cryptographic check succeeds.</p>
        <Indicators rows={indicators} />
        <details className="vr-proof">
          <summary>Proof details</summary>
          <ProofDetails v={v} r={proof} />
        </details>
      </section>

      <div className="cx-actions">
        <Link to="/consumer/scan" className="btn btn--primary">
          <IconCamera width={18} height={18} />
          <span>Scan another product</span>
        </Link>
      </div>
    </>
  )
}

function TestEvidence({ tests }: { tests: QualityTest[] }) {
  return (
    <section className="card" aria-labelledby="vr-tests" data-moo-target="test-evidence">
      <h2 id="vr-tests" className="card__title">
        Recorded testing evidence
      </h2>
      <p className="card__sub">Results recorded by the testing laboratory for this package’s input batches. Milk Chain does not test the product in your hand.</p>
      <div className="vr-tests">
        {tests.map((t) => (
          <article key={t.id} className="vr-test">
            <header className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                <strong className="mono">{t.id}</strong>
                <span className="small muted"> · batch {t.batchId}</span>
              </span>
              <ProvenanceTag value={t.provenance} />
            </header>
            <p className="small muted">
              {t.lab} · {fmtDateTime(t.testedAt)}
            </p>
            <table className="table vr-test__table">
              <caption className="visually-hidden">Test parameters for {t.id}</caption>
              <thead>
                <tr>
                  <th scope="col">Parameter</th>
                  <th scope="col">Result</th>
                  <th scope="col">Limit</th>
                  <th scope="col">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {t.parameters.map((p) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td className="nowrap">{p.value}</td>
                    <td className="nowrap muted">{p.limit ?? '—'}</td>
                    <td className={`vr-test__res vr-test__res--${p.result}`}>{p.result === 'pass' ? 'Within limit' : p.result === 'fail' ? 'Outside limit' : 'Not tested'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {t.evidenceHash && <p className="small muted hash">Report hash {t.evidenceHash}</p>}
          </article>
        ))}
      </div>
    </section>
  )
}

function Failed({ packageId, error, offline, retry }: { packageId: string; error: unknown; offline: boolean; retry: () => void }) {
  const saved = useQuery({ queryKey: ['local', 'scan', packageId], queryFn: async () => (await scans.recent(200)).find((s) => s.packageId === packageId) ?? null })
  return (
    <>
      <header>
        <p className="mono small muted">{packageId}</p>
        <h1 className="cx-h1">{offline ? 'You are offline' : 'Could not verify right now'}</h1>
      </header>
      {offline && saved.data && (
        <section className={`vr-status vr-status--${STATUS[saved.data.status].level} vr-status--saved`}>
          <p className="vr-status__kicker mono">Saved on this device · {relativeTime(saved.data.at)}</p>
          <h2 className="vr-status__title">{STATUS[saved.data.status].title}</h2>
          <p className="vr-status__reason">This is the result from your last scan of this package. It may be out of date. Scan again when you are online for a current check.</p>
        </section>
      )}
      <div className="card">
        <ErrorState error={error} onRetry={retry} compact />
      </div>
      <div className="cx-actions">
        <Link to={`/consumer/complaints/new/${packageId}`} className="btn btn--secondary">
          <span>Write a report to send later</span>
        </Link>
      </div>
    </>
  )
}

function VerifySkeleton({ id }: { id: string }) {
  return (
    <div className="stack" role="status" aria-label={`Verifying ${id}`}>
      <div className="vr-status vr-status--loading">
        <span className="spinner" />
        <p className="vr-status__kicker mono">{id}</p>
        <p className="vr-status__title">Checking this package…</p>
      </div>
      <Skeleton h={140} r={20} />
      <Skeleton h={320} r={20} />
    </div>
  )
}
