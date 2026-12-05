import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { IconHistory } from '../../components/Icons'
import { Badge, EmptyState, Modal } from '../../components/ui'
import { fmtDateTime } from '../../lib/format'
import { scans } from '../../services/db'
import { LEVEL_TONE, STATUS } from './status'

export default function HistoryPage() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['local', 'scans', 'all'], queryFn: () => scans.recent(200) })
  const [confirm, setConfirm] = useState(false)

  return (
    <>
      <header>
        <h1 className="cx-h1">Verification history</h1>
        <p className="cx-lede">Saved only on this device. Tap an item to check it again.</p>
      </header>
      {q.data?.length ? (
        <>
          <ul className="cx-list">
            {q.data.map((s) => (
              <li key={s.packageId}>
                <Link to={`/verify/${s.packageId}`} className="cx-item">
                  <span className="cx-item__main">
                    <span className="cx-item__title">{s.productName ?? 'Unrecognised package'}</span>
                    <span className="cx-item__sub mono">{s.packageId}</span>
                    <span className="cx-item__sub">{fmtDateTime(s.at)}</span>
                  </span>
                  <Badge tone={LEVEL_TONE[STATUS[s.status].level]} dot>
                    {STATUS[s.status].short}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
          <button className="cx-link-btn" style={{ justifySelf: 'start', color: 'var(--danger)' }} onClick={() => setConfirm(true)}>
            Clear history
          </button>
        </>
      ) : (
        <div className="card">
          <EmptyState icon={<IconHistory width={22} height={22} />} title="No scans yet" body="Each product you verify is saved here so you can check it again later." action={<Link to="/consumer/scan" className="ibtn ibtn--primary">Scan a product</Link>} />
        </div>
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Clear verification history?"
        footer={
          <>
            <button className="ibtn" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="ibtn ibtn--danger"
              onClick={async () => {
                await scans.clear()
                qc.invalidateQueries({ queryKey: ['local'] })
                setConfirm(false)
              }}
            >
              Clear history
            </button>
          </>
        }
      >
        <p>This removes the list from this device. Reports you submitted are not affected.</p>
      </Modal>
    </>
  )
}
