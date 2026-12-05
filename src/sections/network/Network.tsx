import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { CITY_VIEWBOX, CityBase, PLACES } from '../../components/CityBase'
import { SectionHeader } from '../../components/SectionHeader'
import { ease } from '../../lib/motion'
import './Network.css'

type Layer = 'farmers' | 'collection' | 'processor' | 'distributors' | 'retailers' | 'consumers' | 'authority'
type Pt = { x: number; y: number }

const LAYERS: { id: Layer; label: string; body: string }[] = [
  { id: 'farmers', label: 'Farmers', body: 'Milk enters as pooled batches from registered producers.' },
  { id: 'collection', label: 'Collection Centres', body: 'Batches are received, chilled and tested.' },
  { id: 'processor', label: 'Processor', body: 'Production lots are created and packages serialized.' },
  { id: 'distributors', label: 'Distributors', body: 'Cartons and shipments are recorded on receipt and dispatch.' },
  { id: 'retailers', label: 'Retailers', body: 'Shops confirm the cartons they receive.' },
  { id: 'consumers', label: 'Consumers', body: 'Shoppers scan, verify and report.' },
  { id: 'authority', label: 'Food Safety Authorities', body: 'Receive evidence-backed leads for authorised inspection.' },
]

const FARMERS: Pt[] = [
  { x: 60, y: 90 },
  { x: 110, y: 60 },
  { x: 430, y: 40 },
  { x: 500, y: 70 },
  { x: 575, y: 110 },
  { x: 40, y: 300 },
  { x: 60, y: 430 },
  { x: 120, y: 480 },
  { x: 520, y: 470 },
  { x: 570, y: 400 },
]
const COLLECTION: Pt[] = [
  { x: 150, y: 110 },
  { x: 500, y: 130 },
  { x: 110, y: 410 },
  { x: 500, y: 420 },
]
const PROCESSOR: Pt = { x: 250, y: 252 }
const DISTRIBUTORS: Pt[] = [PLACES.yeshwanthpur, { x: 400, y: 222 }, { x: 300, y: 352 }]
const RETAILERS: { p: Pt; d: number }[] = [
  { p: PLACES.malleshwaram, d: 0 },
  { p: PLACES.hebbal, d: 0 },
  { p: { x: 172, y: 196 }, d: 0 },
  { p: PLACES.indiranagar, d: 1 },
  { p: { x: 450, y: 266 }, d: 1 },
  { p: { x: 430, y: 180 }, d: 1 },
  { p: PLACES.jayanagar, d: 2 },
  { p: { x: 352, y: 404 }, d: 2 },
  { p: { x: 236, y: 398 }, d: 2 },
]
const AUTHORITY: Pt = { x: 548, y: 300 }

const curve = (a: Pt, b: Pt, bend = 0.15) => {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const dx = b.x - a.x
  const dy = b.y - a.y
  return `M${a.x} ${a.y} Q${mx - dy * bend} ${my + dx * bend} ${b.x} ${b.y}`
}

const nearest = (p: Pt, list: Pt[]) => list.reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best))

export function Network() {
  const [focus, setFocus] = useState<Layer | null>(null)

  const links = useMemo(() => {
    const l: { d: string; layer: Layer; dashed?: boolean }[] = []
    FARMERS.forEach((f) => l.push({ d: curve(f, nearest(f, COLLECTION), 0.1), layer: 'farmers' }))
    COLLECTION.forEach((c) => l.push({ d: curve(c, PROCESSOR, 0.12), layer: 'collection' }))
    DISTRIBUTORS.forEach((d) => l.push({ d: curve(PROCESSOR, d, 0.15), layer: 'processor' }))
    RETAILERS.forEach((r) => l.push({ d: curve(DISTRIBUTORS[r.d], r.p, 0.12), layer: 'distributors' }))
    DISTRIBUTORS.forEach((d) => l.push({ d: curve(AUTHORITY, d, -0.12), layer: 'authority', dashed: true }))
    return l
  }, [])

  const dim = (layer: Layer) => (focus && focus !== layer ? 'is-dim' : '')

  return (
    <section className="section section--white network" id="network" aria-labelledby="network-title">
      <div className="container">
        <SectionHeader eyebrow="Supply chain network" title="Every Participant, One Connected Record." id="network-title" aside={<span className="sim-badge">Simulated network · not a real deployment</span>}>
          <p>Milk Chain links each participant to the records they create. The demonstration network below uses a layout inspired by Bengaluru. It does not represent any real deployment, and Milk Chain has no partnership or integration with KMF, Nandini or FSSAI.</p>
        </SectionHeader>

        <div className="network__grid">
          <div className="network__map">
            <svg viewBox={CITY_VIEWBOX} role="img" aria-label="Simulated supply-chain network: farmers on the outskirts feed collection centres, which supply one processor; the processor ships to three distributors, who supply retailers and their consumers. A food safety authority node connects to distributors for inspection leads.">
              <CityBase />

              <g className="network__links">
                {links.map((k, i) => (
                  <g key={i} className={dim(k.layer)}>
                    <path d={k.d} className={`network__link ${k.dashed ? 'network__link--dashed' : ''}`} />
                    {!k.dashed && <path d={k.d} className="network__pulse" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />}
                  </g>
                ))}
              </g>

              <g className={dim('consumers')}>
                {RETAILERS.flatMap(({ p }, i) =>
                  [0, 1, 2].map((j) => {
                    const a = (i * 1.7 + j * 2.1) % (Math.PI * 2)
                    return <circle key={`${i}-${j}`} cx={p.x + Math.cos(a) * 18} cy={p.y + Math.sin(a) * 18} r="2.4" className="network__consumer" />
                  }),
                )}
              </g>
              <g className={dim('farmers')}>
                {FARMERS.map((f, i) => (
                  <circle key={i} cx={f.x} cy={f.y} r="4" className="network__farmer" />
                ))}
              </g>
              <g className={dim('collection')}>
                {COLLECTION.map((c, i) => (
                  <rect key={i} x={c.x - 7} y={c.y - 7} width="14" height="14" rx="3" className="network__collection" />
                ))}
              </g>
              <g className={dim('retailers')}>
                {RETAILERS.map(({ p }, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r="5.5" className="network__retailer" />
                ))}
              </g>
              <g className={dim('distributors')}>
                {DISTRIBUTORS.map((d, i) => (
                  <g key={i}>
                    <circle cx={d.x} cy={d.y} r="11" className="network__distributor" />
                    <text x={d.x} y={d.y + 3.5} textAnchor="middle" className="network__tag">
                      D{i + 1}
                    </text>
                  </g>
                ))}
              </g>
              <g className={dim('processor')}>
                <circle cx={PROCESSOR.x} cy={PROCESSOR.y} r="24" className="network__processor-halo" />
                <circle cx={PROCESSOR.x} cy={PROCESSOR.y} r="15" className="network__processor" />
                <text x={PROCESSOR.x} y={PROCESSOR.y + 4} textAnchor="middle" className="network__tag network__tag--light">
                  P
                </text>
              </g>
              <g className={dim('authority')}>
                <rect x={AUTHORITY.x - 15} y={AUTHORITY.y - 15} width="30" height="30" rx="6" className="network__authority" />
                <path d={`M${AUTHORITY.x - 6} ${AUTHORITY.y} l4 4 l8 -9`} className="network__authority-check" />
              </g>
            </svg>
            <p className="network__caption mono">Bengaluru-inspired layout · synthetic participants · not to scale</p>
          </div>

          <ul className="network__legend" aria-label="Network participants. Hover or focus a participant to highlight it on the map.">
            {LAYERS.map((l, i) => (
              <motion.li key={l.id} initial={{ opacity: 0, x: 16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06, duration: 0.5, ease: ease.out }}>
                <button
                  className={`network__item ${focus === l.id ? 'is-focus' : ''}`}
                  onMouseEnter={() => setFocus(l.id)}
                  onMouseLeave={() => setFocus(null)}
                  onFocus={() => setFocus(l.id)}
                  onBlur={() => setFocus(null)}
                >
                  <span className={`network__swatch network__swatch--${l.id}`} aria-hidden="true" />
                  <span>
                    <span className="network__item-label">{l.label}</span>
                    <span className="network__item-body">{l.body}</span>
                  </span>
                </button>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
