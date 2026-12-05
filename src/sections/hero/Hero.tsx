import { motion } from 'framer-motion'
import { Button } from '../../components/Button'
import { ease } from '../../lib/motion'
import { HeroVisual } from './HeroVisual'
import './Hero.css'

const line = {
  hidden: { opacity: 0, y: 28 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.9, ease: ease.out, delay: 0.1 + i * 0.09 } }),
}

const TRUST = ['Serialized product identity', 'Batch-linked records', 'Investigation agents']

export function Hero() {
  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      <div className="container hero__grid">
        <div className="hero__copy">
          <motion.p className="hero__category" variants={line} custom={0} initial="hidden" animate="show">
            <span className="hero__category-dot" aria-hidden="true" />
            Food safety infrastructure
          </motion.p>

          <h1 id="hero-title" className="hero__title">
            <motion.span className="hero__title-line" variants={line} custom={1} initial="hidden" animate="show">
              Every Drop Has a Story.
            </motion.span>
            <motion.span className="hero__title-line hero__title-line--accent" variants={line} custom={2} initial="hidden" animate="show">
              Make It Verifiable.
            </motion.span>
          </h1>

          <motion.p className="hero__lede" variants={line} custom={3} initial="hidden" animate="show">
            Milk Chain connects dairy producers, distributors, retailers and consumers through unique product identities, verifiable supply-chain records and intelligent investigation.
          </motion.p>

          <motion.div className="hero__ctas" variants={line} custom={4} initial="hidden" animate="show">
            <Button href="#solution" icon>
              Explore Milk Chain
            </Button>
            <Button href="#how-it-works" variant="secondary">
              See How It Works
            </Button>
          </motion.div>

          <motion.ul className="hero__trust" aria-label="Core technology" variants={line} custom={5} initial="hidden" animate="show">
            {TRUST.map((t) => (
              <li key={t}>
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M2.5 7.2 5.6 10 11.5 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t}
              </li>
            ))}
          </motion.ul>
        </div>

        <motion.div
          className="hero__visual"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: ease.out, delay: 0.2 }}
        >
          <HeroVisual />
          <p className="hero__visual-caption mono">Know your milk. Trace every link.</p>
        </motion.div>
      </div>
    </section>
  )
}
