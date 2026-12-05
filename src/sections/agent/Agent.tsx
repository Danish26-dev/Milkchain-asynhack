import { motion } from 'framer-motion'
import { SectionHeader } from '../../components/SectionHeader'
import { DEMO_INVESTIGATION as C } from '../../data/demo'
import { ease, fadeUp, inView, stagger } from '../../lib/motion'
import './Agent.css'

const RESPONSIBILITIES = [
  'Monitor product identity events',
  'Correlate consumer complaints',
  'Analyse distribution records',
  'Detect suspicious geographical clusters',
  'Identify affected batches',
  'Generate evidence-backed investigation reports',
  'Recommend locations for authorised inspection',
]

const SOURCES = [
  { label: 'Identity events', y: 50 },
  { label: 'Consumer complaints', y: 120 },
  { label: 'Distribution records', y: 190 },
  { label: 'Geo clusters', y: 260 },
]

const ROWS: { k: string; v: string | number; tone?: 'risk' }[] = [
  { k: 'Region', v: C.region },
  { k: 'Suspicious distributor', v: C.distributor },
  { k: 'Duplicate identity events', v: C.duplicateEvents },
  { k: 'Consumer complaints', v: C.complaints },
  { k: 'Affected retail outlets', v: C.outlets },
  { k: 'Risk classification', v: C.risk, tone: 'risk' },
]

function AgentDiagram() {
  const cx = 300
  const cy = 155
  return (
    <svg className="agent__diagram" viewBox="0 0 520 310" role="img" aria-label="Diagram: identity events, consumer complaints, distribution records and geographical clusters flow into the Master Investigation Agent, which produces an investigation case">
      <defs>
        <radialGradient id="agent-core" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#1546D9" stopOpacity="0.55" />
          <stop offset="1" stopColor="#1546D9" stopOpacity="0" />
        </radialGradient>
      </defs>
      {SOURCES.map((s, i) => {
        const d = `M150 ${s.y} C 220 ${s.y}, 230 ${cy}, ${cx - 38} ${cy}`
        return (
          <g key={s.label}>
            <path d={d} className="agent__link" />
            <path d={d} className="agent__flow" style={{ animationDelay: `${i * 0.45}s` }} />
            <rect x="4" y={s.y - 17} width="146" height="34" rx="17" className="agent__source" />
            <circle cx="22" cy={s.y} r="4" className="agent__source-dot" />
            <text x="34" y={s.y + 4} className="agent__source-text">
              {s.label}
            </text>
          </g>
        )
      })}
      <circle cx={cx} cy={cy} r="70" fill="url(#agent-core)" />
      <circle cx={cx} cy={cy} r="46" className="agent__ring agent__ring--spin" />
      <circle cx={cx} cy={cy} r="36" className="agent__core" />
      <text x={cx} y={cy - 2} textAnchor="middle" className="agent__core-text">
        MASTER
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" className="agent__core-text agent__core-text--sub">
        AGENT
      </text>
      <path d={`M${cx + 46} ${cy} L 430 ${cy}`} className="agent__link agent__link--out" />
      <path d={`M${cx + 46} ${cy} L 430 ${cy}`} className="agent__flow agent__flow--out" />
      <rect x="430" y={cy - 30} width="86" height="60" rx="10" className="agent__case" />
      <text x="473" y={cy - 6} textAnchor="middle" className="agent__case-label">
        CASE
      </text>
      <text x="473" y={cy + 12} textAnchor="middle" className="agent__case-id">
        {C.caseId}
      </text>
    </svg>
  )
}

export function Agent() {
  return (
    <section className="section section--dark agent" id="agent" aria-labelledby="agent-title">
      <div className="container">
        <SectionHeader eyebrow="Milk Chain Master Investigation Agent" title="From Suspicious Scans to Actionable Intelligence." id="agent-title">
          <p>The Master Investigation Agent joins signals that usually sit in separate places. It turns scans, complaints and distribution records into a single evidence-backed lead for a human investigator.</p>
        </SectionHeader>

        <div className="agent__grid">
          <motion.div className="agent__visual" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.9, ease: ease.out }}>
            <AgentDiagram />
            <motion.ul className="agent__duties" variants={stagger(0.06)} {...inView}>
              {RESPONSIBILITIES.map((r, i) => (
                <motion.li key={r} variants={fadeUp}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                  {r}
                </motion.li>
              ))}
            </motion.ul>
          </motion.div>

          <motion.article className="report" aria-labelledby="report-title" variants={stagger(0.09, 0.15)} {...inView}>
            <motion.header className="report__head" variants={fadeUp}>
              <div>
                <p className="report__kicker mono">Investigation report</p>
                <h3 id="report-title" className="report__id mono">
                  CASE: {C.caseId}
                </h3>
              </div>
              <span className="sim-badge report__sim">Simulated demonstration data</span>
            </motion.header>

            <dl className="report__rows">
              {ROWS.map((r) => (
                <motion.div key={r.k} className={`report__row ${r.tone === 'risk' ? 'report__row--risk' : ''}`} variants={fadeUp}>
                  <dt>{r.k}</dt>
                  <dd className="mono">{r.tone === 'risk' ? <span className="report__risk">{r.v}</span> : r.v}</dd>
                </motion.div>
              ))}
            </dl>

            <motion.div className="report__action" variants={fadeUp}>
              <p className="report__kicker mono">Recommended action</p>
              <p>{C.action}</p>
            </motion.div>

            <motion.p className="report__guard" variants={fadeUp}>
              The agent produces leads and recommendations. It does not declare any business guilty or order enforcement. Inspections and any action are decided by authorised people.
            </motion.p>
          </motion.article>
        </div>
      </div>
    </section>
  )
}
