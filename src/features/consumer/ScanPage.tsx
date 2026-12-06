import QrScanner from 'qr-scanner'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { IconAlert, IconCamera, IconKeyboard, IconSwitch, IconTorch } from '../../components/Icons'
import { isDemo } from '../../config/env'
import { parseQrPayload } from '../../lib/qrPayload'
import { SAMPLES } from './status'
import './ScanPage.css'

type CamState = 'starting' | 'scanning' | 'denied' | 'no_camera' | 'insecure' | 'error' | 'stopped'

const REASON: Record<string, string> = {
  empty: 'Enter a package ID.',
  not_milkchain: 'This is not a Milk Chain code. Look for the Milk Chain QR on the pack.',
  bad_format: `That does not look like a Milk Chain package ID. IDs look like ${SAMPLES[0].id}.`,
}

export default function ScanPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const video = useRef<HTMLVideoElement>(null)
  const scanner = useRef<QrScanner | null>(null)
  const [cam, setCam] = useState<CamState>(params.get('manual') ? 'stopped' : 'starting')
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([])
  const [camIndex, setCamIndex] = useState(0)
  const [hasFlash, setHasFlash] = useState(false)
  const [flashOn, setFlashOn] = useState(false)
  const [invalid, setInvalid] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const [manualErr, setManualErr] = useState<string | null>(null)
  const lastInvalid = useRef(0)
  const inputId = useId()

  const go = useCallback(
    (packageId: string, token: string | null) => {
      navigator.vibrate?.(40)
      scanner.current?.stop()
      navigate(`/verify/${packageId}${token ? `?t=${encodeURIComponent(token)}` : ''}`)
    },
    [navigate],
  )

  const start = useCallback(async () => {
    if (!video.current) return
    if (!window.isSecureContext) return setCam('insecure')
    setCam('starting')
    try {
      if (!(await QrScanner.hasCamera())) return setCam('no_camera')
      scanner.current?.destroy()
      const s = new QrScanner(
        video.current,
        (res) => {
          const parsed = parseQrPayload(res.data)
          if (parsed.ok) return go(parsed.packageId, parsed.token)
          // keep scanning, but do not flash a message on every frame
          if (Date.now() - lastInvalid.current > 2500) {
            lastInvalid.current = Date.now()
            setInvalid(REASON[parsed.reason])
          }
        },
        { preferredCamera: 'environment', maxScansPerSecond: 8, returnDetailedScanResult: true, highlightScanRegion: false, highlightCodeOutline: false },
      )
      scanner.current = s
      await s.start()
      setCam('scanning')
      setHasFlash(await s.hasFlash().catch(() => false))
      setCameras(await QrScanner.listCameras(true).catch(() => []))
    } catch (e) {
      const name = (e as DOMException)?.name
      const msg = String((e as Error)?.message ?? e)
      if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) setCam('denied')
      else if (name === 'NotFoundError' || /not found/i.test(msg)) setCam('no_camera')
      else setCam('error')
    }
  }, [go])

  useEffect(() => {
    if (cam === 'starting') start()
    return undefined
    // start once on mount; later starts are user-initiated
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => scanner.current?.destroy(), [])

  useEffect(() => {
    if (!invalid) return
    const t = setTimeout(() => setInvalid(null), 3500)
    return () => clearTimeout(t)
  }, [invalid])

  const switchCamera = async () => {
    if (!scanner.current || cameras.length < 2) return
    const next = (camIndex + 1) % cameras.length
    await scanner.current.setCamera(cameras[next].id)
    setCamIndex(next)
    setFlashOn(false)
    setHasFlash(await scanner.current.hasFlash().catch(() => false))
  }

  const toggleFlash = async () => {
    if (!scanner.current) return
    await scanner.current.toggleFlash()
    setFlashOn(scanner.current.isFlashOn())
  }

  const submitManual = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseQrPayload(manual)
    if (!parsed.ok) return setManualErr(REASON[parsed.reason])
    go(parsed.packageId, parsed.token)
  }

  return (
    <>
      <header>
        <h1 className="cx-h1">Scan your product</h1>
        <p className="cx-lede">Point your camera at the Milk Chain QR code on the pack.</p>
      </header>

      <section className={`scanner scanner--${cam}`} aria-label="Camera">
        <video ref={video} className="scanner__video" muted playsInline aria-hidden="true" />
        {cam === 'scanning' && (
          <div className="scanner__frame" aria-hidden="true">
            <span className="scanner__corner scanner__corner--tl" />
            <span className="scanner__corner scanner__corner--tr" />
            <span className="scanner__corner scanner__corner--bl" />
            <span className="scanner__corner scanner__corner--br" />
            <span className="scanner__beam" />
          </div>
        )}

        {cam !== 'scanning' && (
          <div className="scanner__overlay" role={cam === 'starting' ? 'status' : 'alert'}>
            {cam === 'starting' && (
              <>
                <span className="spinner" />
                <p>Starting camera…</p>
              </>
            )}
            {cam === 'denied' && (
              <>
                <IconAlert width={28} height={28} />
                <p className="scanner__msg-title">Camera access is blocked</p>
                <p>Allow camera access for this site in your browser settings, then try again. You can also type the package ID below.</p>
                <button className="ibtn" onClick={start}>
                  Try again
                </button>
              </>
            )}
            {cam === 'no_camera' && (
              <>
                <IconCamera width={28} height={28} />
                <p className="scanner__msg-title">No camera found</p>
                <p>Type the package ID printed under the QR code instead.</p>
              </>
            )}
            {cam === 'insecure' && (
              <>
                <IconAlert width={28} height={28} />
                <p className="scanner__msg-title">Camera needs a secure connection</p>
                <p>Open Milk Chain over HTTPS to use the camera. You can still type the package ID.</p>
              </>
            )}
            {cam === 'error' && (
              <>
                <IconAlert width={28} height={28} />
                <p className="scanner__msg-title">The camera could not start</p>
                <p>Another app may be using it. Close other camera apps and try again.</p>
                <button className="ibtn" onClick={start}>
                  Try again
                </button>
              </>
            )}
            {cam === 'stopped' && (
              <>
                <IconCamera width={28} height={28} />
                <button className="ibtn ibtn--primary" onClick={start}>
                  Use camera
                </button>
              </>
            )}
          </div>
        )}

        {cam === 'scanning' && (
          <div className="scanner__controls">
            {cameras.length > 1 && (
              <button className="scanner__ctl" onClick={switchCamera} aria-label="Switch camera">
                <IconSwitch width={20} height={20} />
              </button>
            )}
            {hasFlash && (
              <button className="scanner__ctl" onClick={toggleFlash} aria-pressed={flashOn} aria-label={flashOn ? 'Turn torch off' : 'Turn torch on'}>
                <IconTorch width={20} height={20} />
              </button>
            )}
          </div>
        )}

        <p className="scanner__toast" role="status" aria-live="polite">
          {invalid}
        </p>
      </section>

      <section aria-labelledby="manual-title" className="card">
        <h2 id="manual-title" className="card__title row">
          <IconKeyboard width={20} height={20} /> Enter the package ID
        </h2>
        <form onSubmit={submitManual} className="manual" noValidate>
          <label htmlFor={inputId} className="visually-hidden">
            Package ID
          </label>
          <input
            id={inputId}
            className="input mono"
            value={manual}
            onChange={(e) => {
              setManual(e.target.value)
              setManualErr(null)
            }}
            placeholder={SAMPLES[0].id}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            aria-invalid={!!manualErr || undefined}
            aria-describedby={`${inputId}-hint${manualErr ? ` ${inputId}-err` : ''}`}
          />
          <button className="ibtn ibtn--primary" type="submit">
            Verify
          </button>
        </form>
        <p id={`${inputId}-hint`} className="field__hint" style={{ marginTop: 6 }}>
          Printed under the QR code. Starts with MC-PKG.
        </p>
        {manualErr && (
          <p id={`${inputId}-err`} className="field__error" role="alert">
            {manualErr}
          </p>
        )}
        {(
          <p className="field__hint" style={{ marginTop: 'var(--sp-3)' }}>
            {isDemo ? 'Demo IDs:' : 'Live simulation IDs:'}{' '}
            {SAMPLES.map((s, i) => (
              <span key={s.id}>
                <button type="button" className="cx-link-btn mono" style={{ padding: 0 }} onClick={() => setManual(s.id)}>
                  {s.id}
                </button>
                {i < SAMPLES.length - 1 ? ', ' : ''}
              </span>
            ))}
          </p>
        )}
      </section>
    </>
  )
}
