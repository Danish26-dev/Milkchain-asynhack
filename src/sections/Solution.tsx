import { motion } from 'framer-motion'
import { IconIdentity, IconInvestigate, IconTrace, IconVerify } from '../components/Icons'
import { SectionHeader } from '../components/SectionHeader'
import { fadeUp, inView, stagger } from '../lib/motion'
import './Solution.css'

const HIERARCHY = ['Production Batch', 'Product Package', 'Carton', 'Shipment', 'Retailer']

const CAPABILITIES = [
  {
    key: 'A',
    title: 'Digital Product Identity',
    body: 'Each consumer-facing product receives a unique serialized QR identity linked to its production batch.',
    Icon: IconIdentity,
    detail: (
      <div className="cap__serial mono" aria-hidden="true">
        <span>MC-PKG-008912</span>
        <span className="cap__serial-arrow">→</span>
        <span>MC-BLR-2026-001</span>
      </div>
    ),
  },
  {
    key: 'B',
    title: 'Supply Chain Traceability',
    body: 'Products are connected to parent batches, cartons, distributors and retailers through hierarchical identities.',
    Icon: IconTrace,
    detail: (
      <ol className="cap__hierarchy" aria-label="Identity hierarchy">
        {HIERARCHY.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ol>
    ),
  },
  {
    key: 'C',
    title: 'Consumer Verification',
    body: 'Consumers scan the package QR and view its recorded journey, testing evidence, manufacturing information and verification status.',
    Icon: IconVerify,
    detail: (
      <div className="cap__status" aria-hidden="true">
        <span className="cap__status-dot" />
        Verified Product Identity
      </div>
    ),
  },
  {
    key: 'D',
    title: 'Intelligent Investigation',
    body: 'The Master Investigation Agent correlates duplicate identities, consumer complaints, distribution events and geographical anomalies to identify suspicious patterns.',
    Icon: IconInvestigate,
    detail: (
      <div className="cap__signals" aria-hidden="true">
        {['Duplicates', 'Complaints', 'Distribution', 'Geography'].map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    ),
  },
]

export function Solution() {
  return (
    <section className="section section--white solution" id="solution" aria-labelledby="solution-title">
      <div className="container">
        <SectionHeader eyebrow="The solution" title="One Connected Network. Complete Product Visibility." id="solution-title">
          <p>
            Milk Chain gives every package an identity, links it to the records that explain where it came from, and turns consumer scans and complaints into signals investigators can act on.
          </p>
        </SectionHeader>

        <motion.ul className="solution__grid" variants={stagger(0.1)} {...inView}>
          {CAPABILITIES.map(({ key, title, body, Icon, detail }) => (
            <motion.li key={key} className={`cap cap--${key.toLowerCase()}`} variants={fadeUp} whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
              <div className="cap__head">
                <span className="cap__icon">
                  <Icon width={26} height={26} />
                </span>
                <span className="cap__key mono">{key}</span>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
              <div className="cap__detail">{detail}</div>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  )
}
