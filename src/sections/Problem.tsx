import { motion } from 'framer-motion'
import { IconClock, IconCopy, IconGap } from '../components/Icons'
import { SectionHeader } from '../components/SectionHeader'
import { ease, fadeUp, inView, stagger } from '../lib/motion'
import './Problem.css'

const PROBLEMS = [
  {
    n: '01',
    title: 'Counterfeit Identity',
    body: 'Genuine product identities can be copied and attached to counterfeit products.',
    Icon: IconCopy,
  },
  {
    n: '02',
    title: 'Supply Chain Blind Spots',
    body: 'Distributors and retailers may create gaps between recorded product movement and actual stock movement.',
    Icon: IconGap,
  },
  {
    n: '03',
    title: 'Delayed Investigation',
    body: 'Consumer complaints often lack the connected batch, distributor and geographical information needed for efficient investigation.',
    Icon: IconClock,
  },
]

const CHAIN = [
  { label: 'Processor', state: 'checked' },
  { label: 'Distributor', state: 'gap' },
  { label: 'Retailer', state: 'gap' },
  { label: 'Consumer', state: 'unknown' },
] as const

export function Problem() {
  return (
    <section className="section problem" id="problem" aria-labelledby="problem-title">
      <div className="container">
        <SectionHeader eyebrow="The problem" title="Trust Can Break After Production." id="problem-title">
          <p>
            Legitimate dairy processors run quality checks before products leave the plant. The risk often appears later: counterfeit or potentially adulterated products can enter through downstream distribution and retail channels, where today's records rarely follow each individual package.
          </p>
        </SectionHeader>

        <motion.div className="problem__chain" aria-label="Where verification stops in a typical chain" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.6 }} variants={stagger(0.15)}>
          {CHAIN.map((c, i) => (
            <motion.div key={c.label} className={`problem__node problem__node--${c.state}`} variants={fadeUp}>
              {i > 0 && (
                <motion.span
                  className={`problem__link problem__link--${c.state}`}
                  aria-hidden="true"
                  variants={{ hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 0.7, ease: ease.out } } }}
                />
              )}
              <span className="problem__dot" aria-hidden="true" />
              <span className="problem__node-label">{c.label}</span>
              <span className="problem__node-state mono">{c.state === 'checked' ? 'Quality checked' : c.state === 'gap' ? 'Movement unverified' : 'Cannot verify'}</span>
            </motion.div>
          ))}
        </motion.div>

        <motion.ol className="problem__list" variants={stagger(0.1)} {...inView}>
          {PROBLEMS.map(({ n, title, body, Icon }) => (
            <motion.li key={n} className="problem__card" variants={fadeUp}>
              <div className="problem__card-top">
                <span className="problem__num mono">{n}</span>
                <Icon className="problem__icon" />
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </section>
  )
}
