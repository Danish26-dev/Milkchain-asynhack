import { env, isDemoSession, leaveDemoSession, liveConfigProblems } from '../config/env'
import './ModeBanner.css'

/** Always-visible statement of which data source the app is using. */
export function ModeBanner({ compact }: { compact?: boolean }) {
  const problems = liveConfigProblems()
  if (env.mode === 'demo') {
    return (
      <aside className="mode-banner mode-banner--demo" aria-label="Data source">
        <strong>Demo mode</strong>
        <span>
          {isDemoSession ? 'Judge walkthrough · ' : ''}
          {compact ? 'Synthetic data · nothing is sent or put on-chain' : 'Synthetic Bengaluru data. Nothing you do here is sent to a server or recorded on a blockchain.'}
        </span>
        {isDemoSession && (
          <button type="button" className="mode-banner__leave" onClick={() => leaveDemoSession()}>
            Leave demo
          </button>
        )}
      </aside>
    )
  }
  if (problems.length) {
    return (
      <aside className="mode-banner mode-banner--error" aria-label="Configuration problem" role="alert">
        <strong>Live mode misconfigured</strong>
        <span>{problems[0]}</span>
      </aside>
    )
  }
  return null
}
