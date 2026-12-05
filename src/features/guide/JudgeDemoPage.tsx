import { useEffect } from 'react'
import { Link } from 'react-router'
import '../../components/ui/ui.css'
import { ModeBanner } from '../../components/ModeBanner'
import { Wordmark } from '../../components/Wordmark'
import { isDemo } from '../../config/env'
import { api } from '../../services/api'
import { clearAllLocalData } from '../../services/db'
import { tour } from './store'
import './JudgeDemoPage.css'

const PATHS = [
  { to: '/consumer/home', k: 'Consumer PWA', t: 'Scan → verify → trace → report', d: 'What a shopper sees. No wallet needed.' },
  { to: '/app/overview', k: 'Food-safety intelligence', t: 'Monitor → detect → investigate', d: 'Cases from the Master Investigation Agent.' },
  { to: '/app/dashboard', k: 'Supply-chain dApp', t: 'Register → process → distribute', d: 'Role dashboards, map, ENS and governance.' },
]

/**
 * Entry point for judges. Visiting it activates MOO on this device and plays the welcome.
 * The rest of the app is unchanged for everyone else.
 */
export default function JudgeDemoPage() {
  useEffect(() => {
    tour.set({ active: true, mode: 'welcome', minimised: false })
    document.title = 'Judge walkthrough · Milk Chain'
  }, [])

  return (
    <div className="judge">
      <ModeBanner />
      <header className="judge__top">
        <Link to="/" aria-label="Milk Chain home">
          <Wordmark />
        </Link>
        <span className="badge badge--navy">Judge walkthrough</span>
      </header>
      <main className="judge__main" id="main">
        <p className="judge__eyebrow">Milk Chain · guided demonstration</p>
        <h1 className="judge__title">
          Every drop has a story.
          <br />
          <span>Moo will show you how we verify it.</span>
        </h1>
        <p className="judge__lede">A three-to-four-minute walk through the real application: one milk batch, one package identity, one copied QR code, one consumer report and one investigation case.</p>
        <ul className="judge__paths">
          {PATHS.map((p) => (
            <li key={p.to}>
              <Link to={p.to} className="judge__path">
                <span className="judge__k">{p.k}</span>
                <strong>{p.t}</strong>
                <span className="small muted">{p.d}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="judge__actions">
          <button className="ibtn" onClick={() => tour.set({ mode: 'welcome', minimised: false })}>
            Meet Moo again
          </button>
          <button
            className="ibtn"
            onClick={async () => {
              // Reset Demo: tour progress, on-device reports and scans, and simulated scan events
              tour.reset()
              await Promise.all([clearAllLocalData(), api.resetDemo?.()])
              window.location.reload()
            }}
          >
            Reset demo
          </button>
        </div>
        <p className="judge__note">
          {isDemo
            ? 'Demo mode: every participant, record and case is synthetic Bengaluru data. Nothing is sent to a server or recorded on a blockchain, and nothing here is affiliated with KMF, Nandini or FSSAI.'
            : 'Live mode: data comes from the Milk Chain backend.'}
        </p>
      </main>
    </div>
  )
}
