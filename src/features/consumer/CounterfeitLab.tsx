import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { IconAlert, IconCheck } from '../../components/Icons'
import { Badge } from '../../components/ui'
import { isDemo } from '../../config/env'
import { api } from '../../services/api'
import type { ScanAssessment } from '../../services/api/schemas'
import { emitGuide, onGuideCommand } from '../guide/events'
import './CounterfeitLab.css'

// The map is only fetched once the simulation produces a result
const SupplyMap = lazy(() => import('../../components/map/SupplyMap').then((m) => ({ default: m.SupplyMap })))

const INDIRANAGAR = { lat: 12.9784, lng: 77.6408, area: 'Indiranagar' }
const WHITEFIELD = { lat: 12.9698, lng: 77.75, area: 'Whitefield' }

type Step = { label: string; detail: string; assessment?: ScanAssessment }

/**
 * Labelled demo simulation: a genuine identity is copied onto a counterfeit pack and scanned
 * elsewhere. Every scan goes through api.recordScan, so the same UI shows the backend's real
 * duplicate analysis in live mode. Times are fixed so the run is deterministic.
 */
export function CounterfeitLab({ packageId }: { packageId: string }) {
  const [steps, setSteps] = useState<Step[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ran = useRef(false)
  const result = steps[steps.length - 1]?.assessment

  const run = useCallback(async () => {
    if (running) return
    setRunning(true)
    setError(null)
    setSteps([])
    ran.current = true
    const day = new Date()
    const at = (h: number, m: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).toISOString()
    try {
      await api.resetDemo?.()
      setSteps([{ label: 'Genuine identity selected', detail: `${packageId} is a real, issued package identity.` }])
      const a = await api.recordScan(packageId, { deviceId: 'demo-phone-A', location: INDIRANAGAR, at: at(18, 0) })
      setSteps((s) => [...s, { label: 'First scan · Indiranagar', detail: a.title, assessment: a }])
      const b = await api.recordScan(packageId, { deviceId: 'demo-phone-A', location: INDIRANAGAR, at: at(18, 3) })
      setSteps((s) => [...s, { label: 'Same phone scans again', detail: b.title, assessment: b }])
      setSteps((s) => [...s, { label: 'Copied identity printed on a counterfeit pack', detail: 'The QR is reproduced exactly. It looks genuine to the eye.' }])
      const c = await api.recordScan(packageId, { deviceId: 'demo-phone-B', location: WHITEFIELD, at: at(18, 8) })
      setSteps((s) => [...s, { label: 'Different phone scans the copy · Whitefield', detail: c.title, assessment: c }])
      emitGuide('counterfeit-simulated', { packageId, assessment: c.assessment })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
    }
  }, [packageId, running])

  useEffect(() => onGuideCommand('run-counterfeit-simulation', run), [run])

  const flagged = result?.assessment === 'suspicious'

  // Never render against live data: the lab's synthetic scans must not reach production records.
  if (!isDemo) return null

  return (
    <section className="card clab" data-moo-target="counterfeit-lab" aria-labelledby="clab-title">
      <header className="clab__head">
        <div>
          <p className="clab__kicker">Simulated demonstration · synthetic data, nothing is recorded</p>
          <h2 id="clab-title" className="card__title">
            What if this QR were copied?
          </h2>
        </div>
        <Badge tone="outline">Simulation</Badge>
      </header>
      <p className="small muted">Copy this genuine identity onto a counterfeit pack and scan it elsewhere in Bengaluru. Nothing here changes the real record of this package.</p>
      <button className="clab__run" onClick={run} disabled={running}>
        {running ? 'Simulating…' : steps.length ? 'Run the simulation again' : 'Simulate counterfeit infiltration'}
      </button>
      {error && (
        <p className="field__error" role="alert">
          The simulation could not run: {error}
        </p>
      )}

      <ol className="clab__steps" aria-live="polite">
        <AnimatePresence initial={false}>
          {steps.map((s, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }} className={s.assessment?.assessment === 'suspicious' ? 'is-alert' : ''}>
              <span className="clab__n mono">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <strong>{s.label}</strong>
                <span className="small muted"> · {s.detail}</span>
                {s.assessment?.kind === 'repeat_visit' && <span className="clab__tag">Counted as one package</span>}
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>

      <AnimatePresence>
        {result && result.comparison && !running && (
          <motion.div className={`clab__result ${flagged ? 'is-flagged' : ''}`} data-moo-target="counterfeit-result" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} role="status">
            <p className="clab__verdict">
              {flagged ? <IconAlert width={20} height={20} /> : <IconCheck width={20} height={20} />}
              {flagged ? 'Potential duplicate package identity' : result.title}
            </p>
            <dl className="clab__facts">
              <div>
                <dt>Separate devices</dt>
                <dd>{result.distinctDevices}</dd>
              </div>
              <div>
                <dt>Distance</dt>
                <dd>{result.comparison.distanceKm} km</dd>
              </div>
              <div>
                <dt>Time apart</dt>
                <dd>{result.comparison.minutesApart} min</dd>
              </div>
              <div>
                <dt>Implied speed</dt>
                <dd>{result.comparison.impliedSpeedKmh} km/h</dd>
              </div>
            </dl>
            <p className="small">{result.explanation}</p>
            <Suspense fallback={<div className="clab__map clab__map--loading" />}>
              <div className="clab__map">
                <SupplyMap
                  label={`Map: scans of ${packageId} in ${result.comparison.fromArea} and ${result.comparison.toArea}`}
                  height={220}
                  markers={[
                    { id: 'a', lat: INDIRANAGAR.lat, lng: INDIRANAGAR.lng, color: '#1546D9', radius: 9, label: 'First scan · Indiranagar · phone A' },
                    { id: 'b', lat: WHITEFIELD.lat, lng: WHITEFIELD.lng, color: '#C2341B', radius: 9, label: 'Duplicate · Whitefield · phone B' },
                  ]}
                  lines={[{ id: 'ab', from: [INDIRANAGAR.lat, INDIRANAGAR.lng], to: [WHITEFIELD.lat, WHITEFIELD.lng], color: '#C2341B', dashed: true, weight: 3 }]}
                />
              </div>
            </Suspense>
            <p className="clab__fine">A repeated scan alone does not prove counterfeiting. Scans from the same phone are repeat visits. Only separate devices verifying the same identity far apart (more than 5 km in this demo) raise a lead for investigators.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
