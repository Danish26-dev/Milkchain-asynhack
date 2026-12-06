import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { IconAlert, IconCheck } from '../../components/Icons'
import { isDemo } from '../../config/env'
import { fmtDateTime } from '../../lib/format'
import { getScanSessionId } from '../../lib/scanSession'
import { api } from '../../services/api'
import type { ScanRecorded, ScanSubmission } from '../../services/api/schemas'
import { verificationKey } from '../../services/queries'

type Loc = NonNullable<ScanSubmission['location']>
type State = { kind: 'idle' } | { kind: 'sending' } | { kind: 'done'; r: ScanRecorded; withLocation: boolean } | { kind: 'failed'; message: string }
type LocState = 'not_shared' | 'asking' | 'denied' | 'unavailable' | 'shared'

// One POST per package and token per page load, even if React mounts the panel twice.
const sent = new Map<string, Promise<ScanRecorded>>()

/**
 * Records this physical verification with the backend (POST /scans) and reports, in plain words,
 * whether it counted. The QR token is forwarded unchanged and never invented. Location is attached
 * only after the person taps "Add my location".
 */
export function ScanRecord({ packageId, token }: { packageId: string; token: string | null }) {
  const qc = useQueryClient()
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [loc, setLoc] = useState<LocState>('not_shared')
  const live = !isDemo

  const submit = useCallback(
    async (location: Loc | null, force = false) => {
      const key = `${packageId}|${token}|${location ? 'loc' : 'noloc'}`
      setState({ kind: 'sending' })
      try {
        let p = force ? undefined : sent.get(key)
        if (!p) {
          p = api.submitScan(packageId, { sessionId: getScanSessionId(), token, location })
          sent.set(key, p)
          // a failed request may be retried
          p.catch(() => sent.delete(key))
        }
        const r = await p
        // show the backend's view of the package including this scan
        qc.setQueryData(verificationKey(packageId, token), r.verification)
        setState({ kind: 'done', r, withLocation: !!location })
      } catch (e) {
        setState({ kind: 'failed', message: e instanceof Error ? e.message : 'The scan could not be recorded.' })
      }
    },
    [packageId, token, qc],
  )

  useEffect(() => {
    if (live && token) void submit(null)
  }, [live, token, submit])

  const addLocation = () => {
    if (!('geolocation' in navigator) || !window.isSecureContext) return setLoc('unavailable')
    setLoc('asking')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoc('shared')
        void submit({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy }, true)
      },
      (err) => setLoc(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    )
  }

  return (
    <section className="card vr-scan" aria-labelledby="vr-scan-title" aria-live="polite" data-testid="scan-record" data-state={state.kind === 'done' ? (state.r.counted ? 'counted' : 'not_counted') : state.kind}>
      <h2 id="vr-scan-title" className="card__title">
        Your scan
      </h2>
      {!live ? (
        <p className="vr-scan__line vr-scan__line--muted">Demo mode: nothing is sent to a server, so this scan is not recorded or counted.</p>
      ) : !token ? (
        <p className="vr-scan__line vr-scan__line--warn">
          <IconAlert width={16} height={16} aria-hidden="true" />
          <span>
            <b>Not recorded as a scan.</b> This page was opened without the security code from the pack&rsquo;s QR (for example, the ID was typed in or opened from a link). The identity check above still applies. Scan the QR on the pack to record a verification.
          </span>
        </p>
      ) : state.kind === 'sending' || state.kind === 'idle' ? (
        <p className="vr-scan__line vr-scan__line--muted">
          <span className="spinner" aria-hidden="true" /> Recording your scan…
        </p>
      ) : state.kind === 'failed' ? (
        <div className="vr-scan__line vr-scan__line--bad" role="alert">
          <IconAlert width={16} height={16} aria-hidden="true" />
          <span>
            <b>Your scan could not be recorded.</b> {state.message} The identity check above is unaffected.{' '}
            <button type="button" className="linklike" onClick={() => void submit(null, true)}>
              Try again
            </button>
          </span>
        </div>
      ) : state.r.counted ? (
        <p className="vr-scan__line vr-scan__line--ok">
          <IconCheck width={16} height={16} aria-hidden="true" />
          <span>
            <b>Scan recorded and counted.</b> It counts towards Milk Chain&rsquo;s duplicate-identity checks for this package.
            <small className="vr-scan__meta mono">
              {state.r.scanId} · {fmtDateTime(state.r.recordedAt)}
              {state.withLocation ? ' · with location' : ''}
            </small>
          </span>
        </p>
      ) : (
        <p className="vr-scan__line vr-scan__line--warn">
          <IconAlert width={16} height={16} aria-hidden="true" />
          <span>
            <b>Scan recorded but not counted.</b> {state.r.notCountedReason ?? 'The backend did not count this scan.'}
            <small className="vr-scan__meta mono">
              {state.r.scanId} · {fmtDateTime(state.r.recordedAt)}
            </small>
          </span>
        </p>
      )}

      {live && token && (
        <div className="vr-scan__loc">
          {loc === 'shared' ? (
            <p className="small">Your approximate location was attached to this scan as evidence.</p>
          ) : (
            <>
              <p className="small muted">
                {loc === 'denied'
                  ? 'Location not shared. Your scan still counts; it just cannot add distance evidence.'
                  : loc === 'unavailable'
                    ? 'Location is unavailable on this device, so this scan cannot add distance evidence. Verification is unaffected.'
                    : 'Location is not shared. Without it, this scan cannot add distance evidence. Sharing is optional.'}
              </p>
              {loc !== 'unavailable' && (
                <button type="button" className="btn btn--secondary btn--sm" onClick={addLocation} disabled={loc === 'asking' || state.kind === 'sending'}>
                  {loc === 'asking' ? 'Waiting for permission…' : 'Add my location'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
