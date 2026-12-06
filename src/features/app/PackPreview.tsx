import { useState } from 'react'
import { MilkPack } from '../../components/pack/MilkPack'
import { Card, Notice } from '../../components/ui'
import { isDemo } from '../../config/env'
import { resolveQrOrigin, verifyLink } from '../../lib/packageQr'
import type { Verification } from '../../services/api/schemas'

/** The package as a consumer would hold it: a 3D pouch whose back carries the real verification QR. */
export function PackPreview({ v, token = null }: { v: Verification; token?: string | null }) {
  const o = resolveQrOrigin(window.location)
  // the token is only ever one the backend issued (pasted from its QR link); it is never derived here
  const link = verifyLink(o.origin, v.packageId, token)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard unavailable: the link is visible and selectable */
    }
  }

  return (
    <Card title="Printed pack" sub="Click the pack to turn it over. Scan the QR on the back with a phone to verify it." className="pkpack">
      <div className="pkpack__grid">
        <MilkPack v={v} link={link} demo={isDemo} />
        <div className="pkpack__info">
          <p className="small">The QR encodes this verification link, in the same format the backend prints on real packs and the Milk Chain app scanner reads:</p>
          <p className="pkpack__link">
            <a className="mono" href={link} target="_blank" rel="noreferrer">
              {link}
            </a>
          </p>
          <div className="row" style={{ gap: 'var(--sp-2)' }}>
            <button type="button" className="ibtn" onClick={copy}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <a className="ibtn" href={link} target="_blank" rel="noreferrer">
              Open verify page
            </a>
          </div>

          {!o.phoneReachable ? (
            <Notice>
              This QR points to <b className="mono">{new URL(o.origin).host}</b>, which a phone cannot open. Stop the dev server and run <code>npm run dev:phone</code>, then reload this page. The QR will switch to this computer&rsquo;s Wi-Fi address.
            </Notice>
          ) : (
            <Notice tone="info">
              {o.source === 'lan' && (
                <>
                  The QR uses this computer&rsquo;s Wi-Fi address <b className="mono">{new URL(o.origin).host}</b>. Your phone must be on the same Wi-Fi network.{' '}
                </>
              )}
              {o.source === 'configured' && <>The QR uses the configured public address (VITE_PUBLIC_APP_URL). </>}
              {o.secure ? (
                <>The development certificate is self-signed, so the phone shows a security warning the first time. Continue to the site to open it.</>
              ) : (
                <>This address is not HTTPS: the phone camera app can open the link, but the scanner inside the Milk Chain app needs HTTPS to use the camera.</>
              )}
            </Notice>
          )}

          <ol className="pkpack__steps small">
            <li>Turn the pack over to show the QR.</li>
            <li>
              On your phone, either point the camera app at the QR, or open <span className="mono">{o.origin}/consumer/scan</span> and scan from the Milk Chain app.
            </li>
            <li>The phone opens this package&rsquo;s verification: status, recorded journey and proof.</li>
          </ol>

          {!isDemo &&
            (token ? (
              <Notice tone="info">
                This QR carries the security token from the backend-issued link you entered, so a phone scan of it is recorded and <b>counts</b>. Treat it like a printed pack: anyone who can see it can scan it.
              </Notice>
            ) : (
              <Notice>
                <b>This QR has no security token, so a scan of it is recorded but not counted.</b> Real packs carry a token (<span className="mono">?t=</span>) that only the backend can derive. Paste a backend-issued verification link (from <span className="mono">POST /packages/generate</span> or <span className="mono">GET /packages/:id/qr</span>) into the lookup above to put its token on this pack.
              </Notice>
            ))}
        </div>
      </div>
    </Card>
  )
}
