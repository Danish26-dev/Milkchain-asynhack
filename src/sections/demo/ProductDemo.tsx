import { AnimatePresence, motion } from 'framer-motion'
import { useId, useState } from 'react'
import { Button } from '../../components/Button'
import { DecorativeQr } from '../../components/DecorativeQr'
import { IconAlert, IconCheck, IconChevron } from '../../components/Icons'
import { SectionHeader } from '../../components/SectionHeader'
import { DEMO_JOURNEY, DEMO_PRODUCT } from '../../data/demo'
import { ease, fadeUp, inView, stagger } from '../../lib/motion'
import { ComplaintDialog } from './ComplaintDialog'
import './ProductDemo.css'

const FIELDS = [
  { label: 'Product', value: DEMO_PRODUCT.product },
  { label: 'Package ID', value: DEMO_PRODUCT.packageId, mono: true },
  { label: 'Batch', value: DEMO_PRODUCT.batchId, mono: true },
  { label: 'Processor', value: DEMO_PRODUCT.processor },
]

export function ProductDemo() {
  const [openStage, setOpenStage] = useState<string | null>(DEMO_JOURNEY[0].id)
  const [reporting, setReporting] = useState(false)
  const baseId = useId()

  return (
    <section className="section section--white demo" id="demo" aria-labelledby="demo-title">
      <div className="container">
        <SectionHeader eyebrow="Consumer experience" title="One Scan. A Complete Product Journey." id="demo-title" aside={<span className="sim-badge">Interactive demo · synthetic data</span>}>
          <p>This is what a shopper sees after scanning a Milk Chain package. Open any stage to inspect the record behind it, or try reporting a suspicious product.</p>
        </SectionHeader>

        <motion.div className="verify" variants={stagger(0.08)} {...inView} viewport={{ once: true, amount: 0.04 }}>
          <motion.div className="verify__bar" variants={fadeUp}>
            <span className="verify__dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="mono verify__url">verify.milkchain · demo</span>
            <span className="sim-badge">Simulated</span>
          </motion.div>

          <div className="verify__body">
            <motion.aside className="verify__summary" variants={fadeUp} aria-label="Scanned product summary">
              <div className="verify__product">
                <div className="verify__qr">
                  <DecorativeQr color="#101C36" />
                  <span className="verify__scanline" aria-hidden="true" />
                </div>
                <div>
                  <p className="verify__kicker mono">Scanned package</p>
                  <p className="verify__name">{DEMO_PRODUCT.product}</p>
                </div>
              </div>

              <div className="verify__status" role="status">
                <span className="verify__status-icon">
                  <IconCheck width={16} height={16} strokeWidth={2.2} />
                </span>
                <div>
                  <strong>{DEMO_PRODUCT.status}</strong>
                  <span>Identity matches its recorded batch and distribution path.</span>
                </div>
              </div>

              <dl className="verify__fields">
                {FIELDS.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd className={f.mono ? 'mono' : undefined}>{f.value}</dd>
                  </div>
                ))}
              </dl>

              <Button variant="sun" className="verify__report" onClick={() => setReporting(true)}>
                <IconAlert width={18} height={18} />
                Report a Suspicious Product
              </Button>
              <p className="verify__fine">Verification confirms recorded identity and history. It is not a laboratory test of the milk in your hand.</p>
            </motion.aside>

            <motion.div className="verify__journey" variants={fadeUp}>
              <h3 className="verify__journey-title">Recorded journey</h3>
              <ol className="stages">
                {DEMO_JOURNEY.map((s, i) => {
                  const open = openStage === s.id
                  const panelId = `${baseId}-${s.id}`
                  return (
                    <li key={s.id} className={`stage ${open ? 'is-open' : ''}`}>
                      <button className="stage__trigger" aria-expanded={open} aria-controls={panelId} onClick={() => setOpenStage(open ? null : s.id)}>
                        <span className="stage__index mono" aria-hidden="true">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="stage__label">
                          <span className="stage__title">{s.title}</span>
                          <span className="stage__place">{s.place}</span>
                        </span>
                        <span className="stage__time mono">{s.time}</span>
                        <IconChevron className="stage__chevron" width={18} height={18} />
                      </button>
                      <AnimatePresence initial={false}>
                        {open && (
                          <motion.div
                            id={panelId}
                            className="stage__panel"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.4, ease: ease.out }}
                          >
                            <dl className="stage__meta">
                              {s.meta.map((m) => (
                                <div key={m.label}>
                                  <dt>{m.label}</dt>
                                  <dd>{m.value}</dd>
                                </div>
                              ))}
                            </dl>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </li>
                  )
                })}
              </ol>
            </motion.div>
          </div>
        </motion.div>
      </div>

      <ComplaintDialog open={reporting} onClose={() => setReporting(false)} packageId={DEMO_PRODUCT.packageId} batchId={DEMO_PRODUCT.batchId} />
    </section>
  )
}
