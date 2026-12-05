import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import type { Investigation } from '../../services/api/schemas'
import { emitGuide, onGuideCommand } from '../guide/events'

/**
 * Shows the case's own signals flowing into the Master Investigation Agent and out as a case.
 * Counts come straight from the investigation record. Replays on the guide's command.
 */
export function SignalCorrelation({ c }: { c: Investigation }) {
  const [run, setRun] = useState(0)
  useEffect(() => onGuideCommand('replay-correlation', () => setRun((r) => r + 1)), [])
  useEffect(() => {
    const t = setTimeout(() => emitGuide('case-correlated', { caseId: c.caseId }), 2200)
    return () => clearTimeout(t)
  }, [run, c.caseId])

  const signals = [
    { k: 'Duplicate QR events', v: c.duplicateEvents },
    { k: 'Consumer complaints', v: c.complaintCount },
    { k: 'Distribution movements', v: c.movements.length },
    { k: 'Retailer locations', v: c.affectedRetailerIds.length },
    { k: 'Related batches', v: c.batchIds.length },
  ]

  return (
    <section className="card corr" data-moo-target="investigation-correlation" aria-label="How the agent correlated this case">
      <ol className="corr__in" key={run}>
        {signals.map((s, i) => (
          <motion.li key={s.k} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.16, type: 'spring', stiffness: 200, damping: 22 }}>
            <span className="corr__v">{s.v}</span>
            <span className="corr__k">{s.k}</span>
            <motion.span className="corr__wire" aria-hidden="true" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.3 + i * 0.16, duration: 0.5 }} />
          </motion.li>
        ))}
      </ol>
      <motion.div className="corr__agent" key={`a${run}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.1, type: 'spring', stiffness: 180, damping: 16 }}>
        <span className="corr__agent-name">Master Investigation Agent</span>
        <span className="small">correlates signals</span>
      </motion.div>
      <motion.div className="corr__case" key={`c${run}`} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 1.7, duration: 0.5 }}>
        <span className="mono">{c.caseId}</span>
        <strong className={`corr__risk corr__risk--${c.risk}`}>{c.risk} risk</strong>
        <span className="small muted">Lead for human review</span>
      </motion.div>
    </section>
  )
}
