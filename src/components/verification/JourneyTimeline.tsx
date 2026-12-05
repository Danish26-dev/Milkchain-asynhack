import { AnimatePresence, motion } from 'framer-motion'
import { useId, useState } from 'react'
import { fmtDateTime } from '../../lib/format'
import { ease } from '../../lib/motion'
import type { JourneyEvent, JourneyStage } from '../../services/api/schemas'
import { IconChevron } from '../Icons'
import { ProvenanceTag, TransactionLink } from '../proof/Proof'
import { KV } from '../ui'
import { emitGuide } from '../../features/guide/events'
import './JourneyTimeline.css'

export const STAGE_ORDER: JourneyStage[] = ['farm', 'collection_centre', 'quality_testing', 'processing', 'packaging', 'distributor', 'retailer', 'consumer']

export const STAGE_LABEL: Record<JourneyStage, string> = {
  farm: 'Farm',
  collection_centre: 'Collection Centre',
  quality_testing: 'Quality Testing',
  processing: 'Processing Facility',
  packaging: 'Packaging',
  distributor: 'Distributor',
  retailer: 'Retailer',
  consumer: 'Consumer',
}

type Props = { events: JourneyEvent[]; scannedAt?: string; warnFrom?: JourneyStage | null }

/** Vertical journey FARM → CONSUMER. Stages with no record are shown as gaps, not hidden. */
export function JourneyTimeline({ events, scannedAt, warnFrom }: Props) {
  const [open, setOpen] = useState<JourneyStage | null>(null)
  const id = useId()
  const byStage = new Map(events.map((e) => [e.stage, e]))
  const warnIdx = warnFrom ? STAGE_ORDER.indexOf(warnFrom) : -1

  return (
    <ol className="jt">
      {STAGE_ORDER.map((stage, i) => {
        const ev = byStage.get(stage)
        const isConsumer = stage === 'consumer'
        const recorded = !!ev || (isConsumer && !!scannedAt)
        const isOpen = open === stage && !!ev
        const panel = `${id}-${stage}`
        const warn = warnIdx >= 0 && i >= warnIdx
        return (
          <motion.li
            key={stage}
            className={`jt__step ${recorded ? 'is-recorded' : 'is-missing'} ${warn ? 'is-warn' : ''} ${isOpen ? 'is-open' : ''}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05, duration: 0.4, ease: ease.out }}
          >
            <span className="jt__dot" aria-hidden="true" />
            {ev ? (
              <button className="jt__head" aria-expanded={isOpen} aria-controls={panel} onClick={() => {
                  setOpen(isOpen ? null : stage)
                  if (!isOpen) emitGuide('journey-stage-expanded', { stage })
                }}>
                <span className="jt__text">
                  <span className="jt__stage">{STAGE_LABEL[stage]}</span>
                  <span className="jt__who">{ev.participant.name}</span>
                  <span className="jt__when">
                    {ev.location} · {fmtDateTime(ev.timestamp)}
                  </span>
                </span>
                <IconChevron className="jt__chev" width={18} height={18} />
              </button>
            ) : (
              <div className="jt__head jt__head--static">
                <span className="jt__text">
                  <span className="jt__stage">{STAGE_LABEL[stage]}</span>
                  <span className="jt__who">{isConsumer ? (scannedAt ? 'You · this scan' : 'Not yet scanned') : 'No record'}</span>
                  {isConsumer && scannedAt && <span className="jt__when">{fmtDateTime(scannedAt)}</span>}
                </span>
              </div>
            )}
            <AnimatePresence initial={false}>
              {isOpen && ev && (
                <motion.div id={panel} className="jt__panel" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: ease.out }}>
                  <div className="jt__panel-inner">
                    <KV
                      items={[
                        ['Participant', ev.participant.name],
                        ['Location', ev.location],
                        ['Timestamp', fmtDateTime(ev.timestamp)],
                        ['Responsible agent', ev.agent ? <span className="mono">{ev.agent}</span> : 'None recorded'],
                        ['Associated batch', ev.batchId ?? '—'],
                        ...ev.evidence.map((x) => [x.label, x.uri ? <a href={x.uri} target="_blank" rel="noopener noreferrer">{x.value}</a> : x.value] as [string, React.ReactNode]),
                        ['Record type', <ProvenanceTag value={ev.provenance} />],
                        ['Transaction', <TransactionLink chainRef={ev.chainRef} fallback={ev.provenance === 'onchain' ? 'Pending' : 'Not an on-chain record'} />],
                      ]}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.li>
        )
      })}
    </ol>
  )
}
