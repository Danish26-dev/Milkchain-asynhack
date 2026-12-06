import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { ease } from '../../lib/motion'

/*
 * Illustrations for the trust section. They explain the concepts; the live records and
 * transactions are shown separately in the evidence panels, never drawn into these pictures.
 */

const view = { once: true, amount: 0.4 } as const

function useDraw(reduced: boolean | null) {
  return (delay: number, duration = 0.9) => ({
    initial: reduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 },
    whileInView: { pathLength: 1, opacity: 1 },
    viewport: view,
    transition: { duration: reduced ? 0 : duration, delay: reduced ? 0 : delay, ease: ease.out } satisfies Transition,
  })
}

function useReveal(reduced: boolean | null) {
  return (delay: number) => ({
    initial: reduced ? { opacity: 1 } : { opacity: 0, y: 6 },
    whileInView: { opacity: 1, y: 0 },
    viewport: view,
    transition: { duration: reduced ? 0 : 0.5, delay: reduced ? 0 : delay, ease: ease.out } satisfies Transition,
  })
}

/** An agent name at the centre; its ENS records connect to it one by one. */
export function IdentityOrbit({ name }: { name: string }) {
  const reduced = useReducedMotion()
  const draw = useDraw(reduced)
  const reveal = useReveal(reduced)
  const sats = [
    { x: 86, y: 46, k: 'ENS name', v: 'resolver + addr' },
    { x: 314, y: 46, k: 'agent-context', v: 'what it does' },
    { x: 86, y: 214, k: 'agent-endpoint[mcp]', v: 'how to reach it' },
    { x: 314, y: 214, k: 'ERC-8004', v: 'registry link' },
  ]
  return (
    <svg className="trust-viz" viewBox="0 0 400 260" role="img" aria-label={`${name} at the centre, connected to its ENS name, agent-context record, MCP endpoint record and ERC-8004 registry link.`}>
      {sats.map((s, i) => (
        <motion.path key={`l${s.k}`} d={`M200 130 L${s.x} ${s.y}`} className="trust-viz__line" {...draw(0.35 + i * 0.18, 0.7)} />
      ))}
      {sats.map((s, i) => (
        <motion.g key={s.k} {...reveal(0.75 + i * 0.18)}>
          <rect x={s.x - 76} y={s.y - 22} width="152" height="44" rx="10" className="trust-viz__sat" />
          <text x={s.x} y={s.y - 3} textAnchor="middle" className="trust-viz__k">
            {s.k}
          </text>
          <text x={s.x} y={s.y + 13} textAnchor="middle" className="trust-viz__v">
            {s.v}
          </text>
        </motion.g>
      ))}
      <motion.g {...reveal(0)}>
        <rect x="80" y="108" width="240" height="44" rx="22" className="trust-viz__core" />
        <text x="200" y="135" textAnchor="middle" className="trust-viz__name">
          {name}
        </text>
      </motion.g>
    </svg>
  )
}

/** A request enters the governed account; one path executes, the other is refused. */
export function GovernedPaths() {
  const reduced = useReducedMotion()
  const draw = useDraw(reduced)
  const reveal = useReveal(reduced)
  return (
    <svg className="trust-viz" viewBox="0 0 420 260" role="img" aria-label="An agent request enters the governed account's policy check. The authorised path continues to execution; the unauthorised path is rejected and blocked.">
      {/* request into the gate */}
      <motion.path d="M78 130 H168" className="trust-viz__line" {...draw(0.2, 0.6)} />
      <motion.circle
        r="5"
        cy="130"
        className="trust-viz__dot"
        initial={reduced ? { cx: 168, opacity: 0 } : { cx: 78, opacity: 0 }}
        whileInView={reduced ? { cx: 168, opacity: 0 } : { cx: [78, 168, 168], opacity: [0, 1, 0] }}
        viewport={view}
        transition={{ duration: reduced ? 0 : 1.1, delay: reduced ? 0 : 0.5, ease: ease.inOut }}
      />
      <motion.g {...reveal(0)}>
        <circle cx="46" cy="130" r="30" className="trust-viz__sat" />
        <text x="46" y="127" textAnchor="middle" className="trust-viz__k">
          Agent
        </text>
        <text x="46" y="142" textAnchor="middle" className="trust-viz__v">
          request
        </text>
      </motion.g>
      <motion.g {...reveal(0.35)}>
        <rect x="168" y="88" width="88" height="84" rx="14" className="trust-viz__gate" />
        <text x="212" y="124" textAnchor="middle" className="trust-viz__gate-k">
          Policy
        </text>
        <text x="212" y="140" textAnchor="middle" className="trust-viz__gate-k">
          check
        </text>
      </motion.g>

      {/* authorised path */}
      <motion.path d="M256 112 C300 112 300 56 340 56" className="trust-viz__ok" {...draw(1.4, 0.7)} />
      <motion.g {...reveal(1.9)}>
        <rect x="340" y="34" width="72" height="44" rx="10" className="trust-viz__ok-box" />
        <text x="376" y="53" textAnchor="middle" className="trust-viz__ok-k">
          Allowed
        </text>
        <text x="376" y="68" textAnchor="middle" className="trust-viz__ok-v">
          executed
        </text>
      </motion.g>

      {/* unauthorised path, stopped at a barrier */}
      <motion.path d="M256 148 C296 148 296 204 324 204" className="trust-viz__no" {...draw(2.2, 0.6)} />
      <motion.path d="M330 188 V220" className="trust-viz__bar" {...draw(2.75, 0.25)} />
      <motion.g {...reveal(2.9)}>
        <rect x="340" y="182" width="72" height="44" rx="10" className="trust-viz__no-box" />
        <text x="376" y="201" textAnchor="middle" className="trust-viz__no-k">
          Rejected
        </text>
        <text x="376" y="216" textAnchor="middle" className="trust-viz__no-v">
          blocked
        </text>
      </motion.g>
    </svg>
  )
}
