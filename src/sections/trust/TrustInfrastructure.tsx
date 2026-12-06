import { motion, useInView } from 'framer-motion'
import { lazy, Suspense, useRef } from 'react'
import { SectionHeader } from '../../components/SectionHeader'
import { env } from '../../config/env'
import { fadeUp, inView, stagger } from '../../lib/motion'
import { GovernedPaths, IdentityOrbit } from './TrustVisuals'
import './TrustInfrastructure.css'

// Live evidence (ENS reads, governance API, receipt checks) loads only once a card is on screen,
// so the landing page does not fetch chain data or the API client up front.
const TrustEvidence = lazy(() => import('./TrustEvidence'))

const INVESTIGATOR = `investigator.${env.ensParentName}`

const FLOW = [
  { layer: 'ens', title: 'A discoverable identity', body: 'The investigation agent has an ENS name that anyone can look up.' },
  { layer: 'ens', title: 'Context and endpoint', body: 'Its ENS records publish what the agent does and where its MCP endpoint is.' },
  { layer: 'agent', title: 'Evidence is correlated', body: 'The agent links package scans, complaints and custody records into a lead.' },
  { layer: 'agent', title: 'A privileged action is needed', body: 'Acting on a lead, such as recording a proposal, needs the right permission.' },
  { layer: 'blox', title: 'The account checks the policy', body: 'The governed account evaluates who is asking and what they may do.' },
  { layer: 'blox', title: 'Allowed or refused', body: 'An authorised operation executes. An unauthorised one is rejected on-chain.' },
] as const

const LAYER_LABEL = { ens: 'ENS', agent: 'Agent', blox: 'Bloxchain' } as const

export function TrustInfrastructure() {
  return (
    <section className="section trust" id="technology" aria-labelledby="trust-title">
      <div className="container">
        <SectionHeader eyebrow="The trust infrastructure" title="Discoverable agents. Governed execution. Verifiable supply chains." id="trust-title">
          <p>Milk Chain combines discoverable AI agent identities with permission-controlled execution, connecting intelligent investigation with accountable operations.</p>
        </SectionHeader>

        <Architecture />

        <div className="trust__cards">
          <PartnerCard
            kind="ens"
            label="Identity & discovery"
            title="ENS — Agent Identity"
            headline="Every agent needs an identity."
            points={['Human-readable names for every agent', 'Resolver records on-chain', 'Machine-readable agent context', 'MCP endpoint discovery', 'A link to the agent’s ERC-8004 registration']}
            visual={<IdentityOrbit name={INVESTIGATOR} />}
            note="ENS shows who controls a name and what it publishes. It does not verify anyone’s real-world legal identity."
          />
          <PartnerCard
            kind="blox"
            label="Governance & execution"
            title="ParticleCS — Bloxchain Protocol"
            headline="Intelligence needs controlled execution."
            points={['A governed account owned by the food-safety officer', 'Role-based permissions for each agent', 'Policy enforced by the contract itself', 'Authorised operations execute', 'Unauthorised operations are rejected']}
            visual={<GovernedPaths />}
            note="The agent can investigate and request. Only the account’s permissions decide what executes."
          />
        </div>

        <motion.div className="trust-flow" variants={stagger(0.08)} {...inView}>
          <motion.h3 className="trust-flow__title" variants={fadeUp}>
            Identity, intelligence and accountability — working together.
          </motion.h3>
          <ol className="trust-flow__steps">
            {FLOW.map((s, i) => (
              <motion.li key={s.title} className={`trust-step trust-step--${s.layer}`} variants={fadeUp}>
                <span className="trust-step__n mono" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="trust-step__layer mono">{LAYER_LABEL[s.layer]}</span>
                <h4>{s.title}</h4>
                <p>{s.body}</p>
              </motion.li>
            ))}
          </ol>
          <motion.div className="trust-flow__links" variants={fadeUp}>
            <span>See it in the app:</span>
            <a href="/app/agents">ENS agent directory</a>
            <a href="/app/governance">Governance evidence</a>
            <a href="/demo/judge">Jury demo</a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

/** The split of responsibilities: ENS answers "who", Bloxchain answers "what may it execute". */
function Architecture() {
  return (
    <motion.figure className="trust-arch" variants={stagger(0.1)} {...inView} aria-labelledby="trust-arch-cap">
      <figcaption id="trust-arch-cap" className="visually-hidden">
        Milk Chain's Master Investigation Agent relies on two separate layers: ENS for identity and discovery, and Bloxchain for governed execution. Together they form a controlled agent ecosystem.
      </figcaption>
      <motion.div className="trust-arch__node trust-arch__node--top" variants={fadeUp}>
        <span className="mono">Milk Chain</span>
        <strong>Master Investigation Agent</strong>
      </motion.div>
      <div className="trust-arch__split" aria-hidden="true" />
      <div className="trust-arch__cols">
        <motion.div className="trust-arch__col trust-arch__col--ens" variants={fadeUp}>
          <span className="trust-arch__tag mono">ENS · Identity</span>
          <p className="trust-arch__q">Who is this agent, and how can it be discovered?</p>
          <ul>
            <li>Agent discovery</li>
            <li>Agent context</li>
            <li>MCP endpoints</li>
            <li>Registry IDs</li>
          </ul>
        </motion.div>
        <motion.div className="trust-arch__col trust-arch__col--blox" variants={fadeUp}>
          <span className="trust-arch__tag mono">Bloxchain · Governance</span>
          <p className="trust-arch__q">What is this agent allowed to execute?</p>
          <ul>
            <li>Permission rules</li>
            <li>Governed accounts</li>
            <li>Allowed operations</li>
            <li>Rejected operations</li>
          </ul>
        </motion.div>
      </div>
      <div className="trust-arch__join" aria-hidden="true" />
      <motion.div className="trust-arch__node trust-arch__node--bottom" variants={fadeUp}>
        <strong>Controlled agent ecosystem</strong>
      </motion.div>
      <motion.p className="trust-arch__fine" variants={fadeUp}>
        ENS does not enforce permissions, and Bloxchain does not provide discovery. Each does one job.
      </motion.p>
    </motion.figure>
  )
}

function PartnerCard({ kind, label, title, headline, points, visual, note }: { kind: 'ens' | 'blox'; label: string; title: string; headline: string; points: string[]; visual: React.ReactNode; note: string }) {
  const ref = useRef<HTMLElement>(null)
  // mount the live evidence once the card is close to the viewport
  const near = useInView(ref, { once: true, margin: '200px 0px' })
  return (
    <motion.article ref={ref} className={`trust-card trust-card--${kind}`} variants={fadeUp} {...inView} aria-labelledby={`trust-${kind}-title`}>
      <header className="trust-card__head">
        <span className="trust-card__label mono">{label}</span>
        <h3 id={`trust-${kind}-title`} className="trust-card__title">
          {title}
        </h3>
        <p className="trust-card__headline">{headline}</p>
      </header>
      <div className="trust-card__visual">{visual}</div>
      <ul className="trust-card__points">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="trust-card__evidence" aria-live="polite">
        <h4 className="trust-card__ev-title mono">Live evidence</h4>
        {near ? (
          <Suspense fallback={<p className="trust-ev__muted">Loading evidence…</p>}>
            <TrustEvidence kind={kind} />
          </Suspense>
        ) : (
          <p className="trust-ev__muted">Evidence loads as you scroll here.</p>
        )}
      </div>
      <p className="trust-card__note">{note}</p>
    </motion.article>
  )
}
