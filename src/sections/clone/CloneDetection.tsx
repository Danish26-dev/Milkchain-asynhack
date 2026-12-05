import { AnimatePresence, motion, useInView } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { CITY_VIEWBOX, CityBase, PLACES } from '../../components/CityBase'
import { SectionHeader } from '../../components/SectionHeader'
import { ease } from '../../lib/motion'
import './CloneDetection.css'

const PKG = 'MC-PKG-008912'

type Scan = { key: string; place: keyof typeof PLACES; time: string; offset: string; onRoute: boolean }

const SCANS: Scan[] = [
  { key: 'A', place: 'malleshwaram', time: '08:12', offset: 'First scan', onRoute: true },
  { key: 'B', place: 'electronicCity', time: '08:50', offset: '+38 min', onRoute: false },
  { key: 'C', place: 'whitefield', time: '09:04', offset: '+52 min', onRoute: false },
]

const STEPS = [
  {
    title: 'First scan',
    body: `${PKG} is scanned in Malleshwaram. The location matches retailer RTL-0231, where the recorded carton was delivered.`,
    signal: 'Consistent with records',
  },
  {
    title: 'Duplicate identity detection',
    body: 'The same package identity is scanned again 38 minutes later in Electronic City. One identity, two physical locations.',
    signal: 'Duplicate identity',
  },
  {
    title: 'Geographical anomaly',
    body: 'A third scan in Whitefield 52 minutes after the first. Neither location appears on the recorded distribution route, and the distances are implausible for one package.',
    signal: 'Off-route cluster',
  },
  {
    title: 'Investigation alert',
    body: 'Scan pattern, timing, locations and distribution records are correlated into a lead and passed to the Master Investigation Agent for review.',
    signal: 'Lead escalated',
  },
]

export function CloneDetection() {
  const [step, setStep] = useState(0)
  const [auto, setAuto] = useState(true)
  const mapRef = useRef<HTMLDivElement>(null)
  const inView = useInView(mapRef, { amount: 0.4 })

  // step through the scenario automatically while visible, until the user takes over
  useEffect(() => {
    if (!auto || !inView) return
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), step === STEPS.length - 1 ? 5200 : 3400)
    return () => clearTimeout(t)
  }, [auto, inView, step])

  const choose = (i: number) => {
    setAuto(false)
    setStep(i)
  }

  const visibleScans = SCANS.slice(0, Math.min(step + 1, 3))
  const a = PLACES.malleshwaram
  const route = [PLACES.hoskote, PLACES.yeshwanthpur, PLACES.malleshwaram]

  return (
    <section className="section clone" id="investigation" aria-labelledby="clone-title">
      <div className="container">
        <SectionHeader eyebrow="Counterfeit detection" title="Copied QR Codes Leave a Trail." id="clone-title" aside={<span className="sim-badge">Simulated scenario</span>}>
          <p>A counterfeiter can copy a genuine package's QR code onto many fake packages. Every copy still points to one identity, and that identity can only be in one place.</p>
        </SectionHeader>

        <div className="clone__grid">
          <div className="clone__map" ref={mapRef}>
            <svg viewBox={CITY_VIEWBOX} role="img" aria-label={`Stylised map of Bengaluru showing ${visibleScans.length} scan locations for package ${PKG}`}>
              <CityBase />

              {/* recorded distribution route */}
              <motion.polyline
                points={route.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#1546D9"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1.2, ease: ease.out }}
              />
              {route.slice(0, 2).map((p, i) => (
                <g key={p.name}>
                  <rect x={p.x - 6} y={p.y - 6} width="12" height="12" rx="2" fill="#EDECE6" stroke="#1546D9" strokeWidth="2" />
                  <text x={i === 0 ? p.x + 8 : p.x} y={p.y - 14} textAnchor={i === 0 ? 'end' : 'middle'} className="clone__label clone__label--route">
                    {i === 0 ? 'Processor' : 'DIST-006'}
                  </text>
                </g>
              ))}

              {/* anomaly links between duplicate scans */}
              <AnimatePresence>
                {step >= 1 && (
                  <motion.line key="ab" x1={a.x} y1={a.y} x2={PLACES.electronicCity.x} y2={PLACES.electronicCity.y} className="clone__anomaly" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: ease.out }} />
                )}
                {step >= 2 && (
                  <motion.path
                    key="abc"
                    d={`M${a.x} ${a.y} L${PLACES.whitefield.x} ${PLACES.whitefield.y} L${PLACES.electronicCity.x} ${PLACES.electronicCity.y}`}
                    className="clone__anomaly"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.8, ease: ease.out }}
                  />
                )}
                {step >= 3 && (
                  <motion.ellipse key="zone" cx="440" cy="330" rx="140" ry="150" className="clone__zone" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: ease.out }} style={{ transformOrigin: '440px 330px' }} />
                )}
              </AnimatePresence>

              {/* scans */}
              {SCANS.map((s, i) => {
                const p = PLACES[s.place]
                const shown = i < visibleScans.length
                return (
                  <motion.g key={s.key} initial={false} animate={{ opacity: shown ? 1 : 0, scale: shown ? 1 : 0.4 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }}>
                    {shown && <circle cx={p.x} cy={p.y} r="10" className={`clone__ping ${s.onRoute ? '' : 'clone__ping--alert'}`} />}
                    <circle cx={p.x} cy={p.y} r="9" className={`clone__scan ${s.onRoute ? 'clone__scan--ok' : 'clone__scan--alert'}`} />
                    <text x={p.x} y={p.y + 3.5} textAnchor="middle" className="clone__scan-key">
                      {s.key}
                    </text>
                    <text x={p.x} y={p.y + 26} textAnchor="middle" className="clone__label">
                      {PLACES[s.place].name} · {s.time}
                    </text>
                  </motion.g>
                )
              })}
            </svg>
            <div className="clone__legend">
              <span>
                <i className="clone__key clone__key--route" /> Recorded route
              </span>
              <span>
                <i className="clone__key clone__key--ok" /> Scan on route
              </span>
              <span>
                <i className="clone__key clone__key--alert" /> Scan off route
              </span>
              <span className="clone__scale mono">Stylised · not to scale</span>
            </div>
          </div>

          <div className="clone__panel">
            <ol className="clone__steps" aria-label="Detection steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <button className={`clone__step ${i === step ? 'is-active' : ''} ${i < step ? 'is-done' : ''}`} aria-current={i === step ? 'step' : undefined} onClick={() => choose(i)}>
                    <span className="clone__step-num mono">{String(i + 1).padStart(2, '0')}</span>
                    <span className="clone__step-title">{s.title}</span>
                    {i === step && auto && inView && <motion.span key={step} className="clone__step-timer" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: step === STEPS.length - 1 ? 5.2 : 3.4, ease: 'linear' }} />}
                  </button>
                </li>
              ))}
            </ol>

            <div className="clone__detail" aria-live="polite">
              <AnimatePresence mode="wait">
                <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: ease.out }}>
                  <span className={`clone__signal ${step === 0 ? 'is-ok' : step === 3 ? 'is-lead' : 'is-warn'}`}>{STEPS[step].signal}</span>
                  <p>{STEPS[step].body}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <table className="clone__log">
              <caption className="visually-hidden">Scan events for {PKG}</caption>
              <thead>
                <tr>
                  <th scope="col">Scan</th>
                  <th scope="col">Location</th>
                  <th scope="col">Time</th>
                  <th scope="col">On recorded route</th>
                </tr>
              </thead>
              <tbody>
                {SCANS.map((s, i) =>
                  i < visibleScans.length ? (
                    <tr key={s.key} className="is-shown">
                      <td className="mono">{s.key}</td>
                      <td>{PLACES[s.place].name}</td>
                      <td className="mono">{s.offset}</td>
                      <td>{s.onRoute ? <span className="clone__yes">Yes</span> : <span className="clone__no">No</span>}</td>
                    </tr>
                  ) : (
                    <tr key={s.key} className="is-pending">
                      <td className="mono">{s.key}</td>
                      <td colSpan={3}>Awaiting scan</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>

            {auto ? null : (
              <button className="clone__replay" onClick={() => setAuto(true)}>
                Resume autoplay
              </button>
            )}
          </div>
        </div>

        <p className="clone__note">
          <strong>A repeated scan alone does not establish counterfeiting.</strong> Families share packages and shoppers rescan. Milk Chain evaluates scan patterns, timing, locations and supply-chain records together, and flags only combinations that are hard to explain for a single genuine package.
        </p>
      </div>
    </section>
  )
}
