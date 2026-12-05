import { motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion'
import { useRef, useState } from 'react'
import { SectionHeader } from '../components/SectionHeader'
import { fadeUp, inView, stagger } from '../lib/motion'
import './Journey.css'

const STAGES = [
  { verb: 'Register', body: 'Milk batches enter the system.' },
  { verb: 'Test', body: 'Quality-testing evidence is recorded.' },
  { verb: 'Process', body: 'The processor creates production lots.' },
  { verb: 'Identify', body: 'Individual packages receive unique identities.' },
  { verb: 'Distribute', body: 'Cartons and shipments are tracked.' },
  { verb: 'Verify', body: 'Consumers scan and inspect product history.' },
  { verb: 'Investigate', body: 'Suspicious patterns are escalated for investigation.' },
]

export function Journey() {
  const track = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: track, offset: ['start 80%', 'end 45%'] })
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 })
  const [reached, setReached] = useState(-1)

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    // stage i sits at i / (n - 1) along the rail
    setReached(v <= 0.005 ? -1 : Math.min(STAGES.length - 1, Math.floor(v * (STAGES.length - 1) + 0.05)))
  })

  return (
    <section className="section journey" id="how-it-works" aria-labelledby="journey-title">
      <div className="container">
        <SectionHeader eyebrow="How Milk Chain works" title="Seven Linked Stages, From Milk Batch to Investigation." id="journey-title">
          <p>Each stage writes a record that the next stage builds on. A package's identity is only as useful as the chain of records behind it, so the chain is designed to be continuous.</p>
        </SectionHeader>

        <motion.ol ref={track} className="journey__track" variants={stagger(0.07)} {...inView} viewport={{ once: true, amount: 0.08 }}>
          <span className="journey__rail" aria-hidden="true">
            <motion.span className="journey__rail-fill journey__rail-fill--x" style={{ scaleX: progress }} />
            <motion.span className="journey__rail-fill journey__rail-fill--y" style={{ scaleY: progress }} />
          </span>
          {STAGES.map((s, i) => (
            <motion.li key={s.verb} className={`journey__stage ${i <= reached ? 'is-reached' : ''} ${i === STAGES.length - 1 ? 'journey__stage--alert' : ''}`} variants={fadeUp}>
              <span className="journey__marker" aria-hidden="true">
                <span className="mono">{String(i + 1).padStart(2, '0')}</span>
              </span>
              <div className="journey__text">
                <h3 className="journey__verb">{s.verb}</h3>
                <p>{s.body}</p>
              </div>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </section>
  )
}
