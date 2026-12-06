import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Link } from 'react-router'
import { IconCamera, IconChevron, IconDownload, IconShield, IconAlert } from '../../components/Icons'
import { Badge } from '../../components/ui'
import { isDemo } from '../../config/env'
import { relativeTime } from '../../lib/format'
import { ease } from '../../lib/motion'
import { useInstallPrompt } from '../../lib/pwa'
import { drafts, myComplaints, scans } from '../../services/db'
import { LEVEL_TONE, SAMPLES, STATUS } from './status'
import './HomePage.css'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function HomePage() {
  const recent = useQuery({ queryKey: ['local', 'scans'], queryFn: () => scans.recent(3) })
  const reports = useQuery({ queryKey: ['local', 'reports-summary'], queryFn: async () => ({ sent: (await myComplaints.all()).length, pending: (await drafts.all()).filter((d) => d.state !== 'submitted').length }) })
  const { canInstall, install, standalone } = useInstallPrompt()

  return (
    <>
      <motion.section className="home-hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: ease.out }} aria-labelledby="home-title">
        <p className="home-hero__hello">{greeting()}</p>
        <h1 id="home-title" className="home-hero__title">
          Know your milk.
          <br />
          <span>Trace every link.</span>
        </h1>
        <Link to="/consumer/scan" className="cx-big-btn home-hero__scan">
          <IconCamera width={26} height={26} />
          Scan your product
        </Link>
        <Link to="/consumer/scan?manual=1" className="home-hero__manual">
          No camera? Enter the package ID instead
        </Link>
      </motion.section>

      {(
        <section aria-labelledby="try-title">
          <h2 id="try-title" className="cx-section-title">
            {isDemo ? 'Try a demo package' : 'Try a package from the live simulation'}
          </h2>
          {!isDemo && <p className="small muted">Opening a sample here checks its identity. Only scanning a real pack’s QR records a counted scan.</p>}
          <ul className="home-samples">
            {SAMPLES.map((s) => (
              <li key={s.id}>
                <Link to={`/verify/${s.id}`} className="home-sample">
                  <span className="mono">{s.id}</span>
                  <span>{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="recent-title">
        <div className="home-row">
          <h2 id="recent-title" className="cx-section-title">
            Recent verifications
          </h2>
          {!!recent.data?.length && (
            <Link to="/consumer/history" className="home-more">
              See all
            </Link>
          )}
        </div>
        {recent.data?.length ? (
          <ul className="cx-list">
            {recent.data.map((s) => (
              <li key={s.packageId}>
                <Link to={`/verify/${s.packageId}`} className="cx-item">
                  <span className="cx-item__main">
                    <span className="cx-item__title">{s.productName ?? s.packageId}</span>
                    <span className="cx-item__sub mono">
                      {s.packageId} · {relativeTime(s.at)}
                    </span>
                  </span>
                  <Badge tone={LEVEL_TONE[STATUS[s.status].level]} dot>
                    {STATUS[s.status].short}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="home-empty">Products you scan appear here. They are saved only on this device.</p>
        )}
      </section>

      <section aria-labelledby="reports-title">
        <h2 id="reports-title" className="cx-section-title">
          Your reports
        </h2>
        <Link to="/consumer/complaints" className="cx-item">
          <span className="home-icon home-icon--sun">
            <IconAlert width={20} height={20} />
          </span>
          <span className="cx-item__main">
            <span className="cx-item__title">{reports.data ? `${reports.data.sent} submitted` : 'Reports'}</span>
            <span className="cx-item__sub">{reports.data?.pending ? `${reports.data.pending} draft or waiting to send` : 'Track reports you have filed'}</span>
          </span>
          <IconChevron width={18} height={18} style={{ transform: 'rotate(-90deg)' }} />
        </Link>
      </section>

      <section aria-labelledby="safety-title" className="home-safety">
        <h2 id="safety-title" className="cx-section-title">
          Good to know
        </h2>
        <div className="home-tip">
          <span className="home-icon">
            <IconShield width={20} height={20} />
          </span>
          <div>
            <h3>What “verified” means</h3>
            <p>The package’s identity was issued by a registered processor and its recorded journey is consistent. It does not test the milk itself. Lab results are shown separately.</p>
          </div>
        </div>
        <div className="home-tip">
          <span className="home-icon home-icon--sun">
            <IconAlert width={20} height={20} />
          </span>
          <div>
            <h3>If something seems wrong</h3>
            <p>Unusual smell, taste, a broken seal or a code that warns you: stop using the product and report it from the result screen. Milk Chain reports do not replace official food-safety complaints.</p>
          </div>
        </div>
      </section>

      {!standalone && canInstall && (
        <button className="cx-item home-install" onClick={install}>
          <span className="home-icon">
            <IconDownload width={20} height={20} />
          </span>
          <span className="cx-item__main">
            <span className="cx-item__title">Install Milk Chain</span>
            <span className="cx-item__sub">Open from your home screen and use offline</span>
          </span>
        </button>
      )}
    </>
  )
}
