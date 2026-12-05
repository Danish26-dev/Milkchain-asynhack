import { env, liveConfigProblems } from '../config/env'
import './ModeBanner.css'

/** Always-visible statement of which data source the app is using. */
export function ModeBanner({ compact }: { compact?: boolean }) {
  const problems = liveConfigProblems()
  if (env.mode === 'demo') {
    return (
      <div className="mode-banner mode-banner--demo" role="note">
        <strong>Demo mode</strong>
        <span>{compact ? 'Synthetic data · nothing is sent or put on-chain' : 'Synthetic Bengaluru data. Nothing you do here is sent to a server or recorded on a blockchain.'}</span>
      </div>
    )
  }
  if (problems.length) {
    return (
      <div className="mode-banner mode-banner--error" role="alert">
        <strong>Live mode misconfigured</strong>
        <span>{problems[0]}</span>
      </div>
    )
  }
  return null
}
