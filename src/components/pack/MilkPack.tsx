import { useId, useMemo, useState } from 'react'
import { fmtDate } from '../../lib/format'
import { qrPath } from '../../lib/packageQr'
import type { Verification } from '../../services/api/schemas'
import './MilkPack.css'

/**
 * A 3D milk pouch built with CSS transforms. The front carries the product label, the back carries
 * the package's real verification QR. Everything printed on it comes from the package record.
 * Click the pouch (or use the button) to turn it over.
 */
export function MilkPack({ v, link, demo }: { v: Verification; link: string; demo: boolean }) {
  const [back, setBack] = useState(false)
  const qr = useMemo(() => qrPath(link), [link])
  const qrTitle = useId()
  const p = v.product
  const name = p ? p.name.replace(/\s*[—-]\s*\d+\s*ml$/i, '') : 'Milk'
  const turn = () => setBack((b) => !b)
  // quiet zone of 4 modules, as the QR spec requires
  const m = 4

  return (
    <div className="mpack-wrap">
      <div className={`mpack-stage ${back ? 'is-back' : ''}`}>
        <div className="mpack" onClick={turn} data-testid="milk-pack" data-side={back ? 'back' : 'front'}>
          <div className="mpack__face mpack__face--front" aria-hidden={back}>
            <div className="mpack__seal" />
            <div className="mpack__band">
              <span className="mpack__logo">
                <img src="/brand/milkchain-logo-128.png" alt="" width={102} height={128} decoding="async" />
              </span>
              <span className="mpack__brand">
                <b>Milk</b> Chain
              </span>
              <svg className="mpack__wave" viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 18 C 40 40 80 0 120 18 S 200 36 240 14 V40 H0 Z" />
              </svg>
            </div>
            <div className="mpack__body">
              <p className="mpack__name">{name}</p>
              <p className="mpack__size">{p ? `${p.sizeMl} ml` : ''}</p>
              {p && <p className="mpack__proc">Processed by {p.processorName}</p>}
              <div className="mpack__verify">
                <span className="mpack__verify-mark" aria-hidden="true">
                  ✓
                </span>
                <span>
                  Verify this pack
                  <small>QR code on the back</small>
                </span>
              </div>
            </div>
            <div className="mpack__foot">
              <span className="mono">{v.packageId}</span>
              {demo && <span className="mpack__demo">Demo pack</span>}
            </div>
            <div className="mpack__seal mpack__seal--bottom" />
          </div>

          <div className="mpack__face mpack__face--back" aria-hidden={!back}>
            <div className="mpack__seal" />
            <div className="mpack__back">
              <p className="mpack__scan">Scan to verify this pack</p>
              <div className="mpack__qr">
                <svg viewBox={`${-m} ${-m} ${qr.size + 2 * m} ${qr.size + 2 * m}`} shapeRendering="crispEdges" role="img" aria-labelledby={qrTitle}>
                  <title id={qrTitle}>{`QR code for ${v.packageId}: ${link}`}</title>
                  <rect x={-m} y={-m} width={qr.size + 2 * m} height={qr.size + 2 * m} fill="#fff" />
                  <path d={qr.d} fill="#101c36" />
                </svg>
              </div>
              <p className="mpack__id mono">{v.packageId}</p>
              <dl className="mpack__facts">
                <div>
                  <dt>Lot</dt>
                  <dd className="mono">{v.lotId ?? '—'}</dd>
                </div>
                <div>
                  <dt>Packed</dt>
                  <dd>{p ? fmtDate(p.manufacturedAt) : '—'}</dd>
                </div>
                <div>
                  <dt>Use by</dt>
                  <dd>{p ? fmtDate(p.expiresAt) : '—'}</dd>
                </div>
              </dl>
              <p className="mpack__hint">Use your phone camera or the Milk Chain app.{demo ? ' Demo pack, synthetic data.' : ''}</p>
            </div>
            <div className="mpack__seal mpack__seal--bottom" />
          </div>

          <div className="mpack__edge mpack__edge--l" />
          <div className="mpack__edge mpack__edge--r" />
        </div>
        <div className="mpack-shadow" aria-hidden="true" />
      </div>
      <button type="button" className="ibtn mpack-turn" onClick={turn} aria-pressed={back}>
        <span aria-hidden="true">↻</span> {back ? 'Turn to the front' : 'Turn over to see the QR code'}
      </button>
    </div>
  )
}
