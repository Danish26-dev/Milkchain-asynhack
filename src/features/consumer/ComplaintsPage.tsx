import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Badge, EmptyState } from '../../components/ui'
import { IconAlert } from '../../components/Icons'
import { useOnline } from '../../hooks/useOnline'
import { relativeTime } from '../../lib/format'
import { drafts, myComplaints } from '../../services/db'
import { STATE_LABEL, submitDraft } from './draftSync'

export default function ComplaintsPage() {
  const qc = useQueryClient()
  const online = useOnline()
  const local = useQuery({
    queryKey: ['local', 'complaints'],
    queryFn: async () => ({ drafts: (await drafts.all()).filter((d) => d.state !== 'submitted'), sent: await myComplaints.all() }),
  })

  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ['local'] })
    window.addEventListener('mc:drafts-changed', refresh)
    return () => window.removeEventListener('mc:drafts-changed', refresh)
  }, [qc])

  const sendNow = async (id: string) => {
    const d = await drafts.get(id)
    if (!d) return
    const r = await submitDraft({ ...d, state: 'queued' })
    if (r.state === 'submitted') toast.success('Report submitted.')
    else if (r.state === 'failed') toast.error(`Submission failed: ${r.error}`)
    qc.invalidateQueries({ queryKey: ['local'] })
  }

  const data = local.data
  return (
    <>
      <header>
        <h1 className="cx-h1">Your reports</h1>
        <p className="cx-lede">Reports you filed from this device. No account needed.</p>
      </header>

      {data && data.drafts.length > 0 && (
        <section aria-labelledby="drafts-title">
          <h2 id="drafts-title" className="cx-section-title">
            Not sent yet
          </h2>
          <ul className="cx-list">
            {data.drafts.map((d) => {
              const s = STATE_LABEL[d.state]
              const canSend = d.state === 'queued' || d.state === 'failed'
              return (
                <li key={d.id} className="cx-item">
                  <Link to={`/consumer/complaints/new/${d.packageId}`} className="cx-item__main" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className="cx-item__title">{d.productName ?? d.packageId}</span>
                    <span className="cx-item__sub mono">
                      {d.packageId} · edited {relativeTime(d.updatedAt)}
                    </span>
                    {d.error && <span className="cx-item__sub" style={{ color: 'var(--danger)' }}>{d.error}</span>}
                  </Link>
                  <span className="stack" style={{ gap: 6, justifyItems: 'end' }}>
                    <Badge tone={s.tone} dot>
                      {s.label}
                    </Badge>
                    {canSend && (
                      <button className="ibtn" onClick={() => sendNow(d.id)} disabled={!online}>
                        {online ? 'Submit now' : 'Offline'}
                      </button>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="sent-title">
        <h2 id="sent-title" className="cx-section-title">
          Submitted
        </h2>
        {data?.sent.length ? (
          <ul className="cx-list">
            {data.sent.map((c) => (
              <li key={c.id}>
                <Link to={`/consumer/complaints/${c.id}`} className="cx-item">
                  <span className="cx-item__main">
                    <span className="cx-item__title mono">{c.reference}</span>
                    <span className="cx-item__sub">
                      {c.productName ?? c.packageId} · {relativeTime(c.submittedAt)}
                    </span>
                  </span>
                  {c.demo && <Badge tone="outline">Demo</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card">
            <EmptyState icon={<IconAlert width={22} height={22} />} title="No reports yet" body="If a product looks, smells or scans wrong, open its result and choose “Report this product”." action={<Link to="/consumer/scan" className="ibtn ibtn--primary">Scan a product</Link>} />
          </div>
        )}
      </section>
    </>
  )
}
