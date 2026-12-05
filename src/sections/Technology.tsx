import { motion } from 'framer-motion'
import { SectionHeader } from '../components/SectionHeader'
import { fadeUp, inView, stagger } from '../lib/motion'
import './Technology.css'

/**
 * Status is shown honestly. None of these integrations is live in this
 * repository yet; update `status` only when a capability is actually functional.
 */
const PILLARS = [
  {
    tag: 'ENS',
    title: 'Agent Identity',
    body: "Human-readable and discoverable identities for Milk Chain's specialised agents, so every action can be traced to a named agent.",
    status: 'Planned',
    glyph: (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="8" y="16" width="48" height="32" rx="6" />
        <circle cx="22" cy="32" r="6" />
        <path d="M34 28h14M34 36h10" />
      </svg>
    ),
  },
  {
    tag: 'Bloxchain',
    title: 'Governed Actions',
    body: 'On-chain permission controls for sensitive operations, so actions such as escalating a case require human authorisation.',
    status: 'Planned',
    glyph: (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="14" y="28" width="36" height="26" rx="4" />
        <path d="M22 28v-8a10 10 0 0 1 20 0v8" />
        <path d="M32 38v6" />
      </svg>
    ),
  },
  {
    tag: 'AI Agent Network',
    title: 'Investigation Intelligence',
    body: 'Specialised agents coordinating to analyse product identities, complaints and distribution anomalies, reporting to the Master Investigation Agent.',
    status: 'In design',
    glyph: (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="7" />
        <circle cx="12" cy="16" r="4" />
        <circle cx="52" cy="16" r="4" />
        <circle cx="12" cy="48" r="4" />
        <circle cx="52" cy="48" r="4" />
        <path d="M15 19l12 8M49 19l-12 8M15 45l12-8M49 45l-12-8" />
      </svg>
    ),
  },
]

export function Technology() {
  return (
    <section className="section technology" id="technology" aria-labelledby="technology-title">
      <div className="container">
        <SectionHeader eyebrow="Trust and technology" title="Accountable by Design." id="technology-title">
          <p>Three building blocks keep identities, actions and analysis accountable. Each is labelled with its current status. This page does not connect to any of these services.</p>
        </SectionHeader>

        <motion.ul className="tech__grid" variants={stagger(0.1)} {...inView}>
          {PILLARS.map((p) => (
            <motion.li key={p.tag} className="tech" variants={fadeUp}>
              <div className="tech__glyph">{p.glyph}</div>
              <div className="tech__meta">
                <span className="tech__tag mono">{p.tag}</span>
                <span className="tech__status">{p.status}</span>
              </div>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  )
}
