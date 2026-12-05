import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { IconDownload } from '../../components/Icons'
import { Card, KV, Modal } from '../../components/ui'
import { env } from '../../config/env'
import { useInstallPrompt } from '../../lib/pwa'
import { clearAllLocalData, drafts, myComplaints, scans } from '../../services/db'

export default function ProfilePage() {
  const qc = useQueryClient()
  const { canInstall, install, standalone, ios } = useInstallPrompt()
  const [confirm, setConfirm] = useState(false)
  const counts = useQuery({ queryKey: ['local', 'counts'], queryFn: async () => ({ scans: (await scans.recent(1000)).length, drafts: (await drafts.all()).filter((d) => d.state !== 'submitted').length, reports: (await myComplaints.all()).length }) })

  return (
    <>
      <header>
        <h1 className="cx-h1">Profile</h1>
        <p className="cx-lede">Milk Chain works without an account or a crypto wallet. Your history stays on this device.</p>
      </header>

      <Card title="App">
        {standalone ? (
          <p className="small">Milk Chain is installed on this device.</p>
        ) : canInstall ? (
          <button className="ibtn ibtn--primary" onClick={install}>
            <IconDownload width={16} height={16} /> Install Milk Chain
          </button>
        ) : ios ? (
          <p className="small">To install on iPhone or iPad: tap Share, then “Add to Home Screen”.</p>
        ) : (
          <p className="small muted">Your browser has not offered installation. In Chrome or Edge, use the install icon in the address bar or the browser menu.</p>
        )}
        <div style={{ marginTop: 'var(--sp-4)' }}>
          <KV items={[['Data source', env.mode === 'demo' ? 'Demo (synthetic data, nothing sent)' : 'Milk Chain backend'], ['Version', `${__APP_VERSION__}`]]} />
        </div>
      </Card>

      <Card title="Data on this device">
        <KV
          items={[
            ['Saved verifications', counts.data?.scans ?? '…'],
            ['Unsent report drafts', counts.data?.drafts ?? '…'],
            ['Submitted reports', counts.data?.reports ?? '…'],
          ]}
        />
        <p className="small muted" style={{ margin: 'var(--sp-3) 0' }}>
          Location is only read when you tap “Share my approximate location” in a report, and is rounded to about 1 km.
        </p>
        <button className="ibtn ibtn--danger" onClick={() => setConfirm(true)}>
          Delete all data on this device
        </button>
      </Card>

      <Card title="More">
        <ul className="cx-list">
          <li>
            <Link to="/" className="cx-item">
              About Milk Chain
            </Link>
          </li>
          <li>
            <Link to="/app" className="cx-item">
              <span className="cx-item__main">
                <span className="cx-item__title">Supply chain & authority app</span>
                <span className="cx-item__sub">For registered participants and food-safety officers. Requires a wallet.</span>
              </span>
            </Link>
          </li>
        </ul>
      </Card>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete all Milk Chain data on this device?"
        footer={
          <>
            <button className="ibtn" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="ibtn ibtn--danger"
              onClick={async () => {
                await clearAllLocalData()
                qc.invalidateQueries({ queryKey: ['local'] })
                setConfirm(false)
                toast.success('Local data deleted.')
              }}
            >
              Delete everything
            </button>
          </>
        }
      >
        <p>This removes your verification history, unsent drafts and the list of reports on this device. Reports already submitted stay with Milk Chain.</p>
      </Modal>
    </>
  )
}
