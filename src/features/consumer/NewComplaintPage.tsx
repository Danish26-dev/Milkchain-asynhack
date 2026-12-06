import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import '../../components/Button.css'
import { Button } from '../../components/Button'
import { IconClose, IconMap, IconUpload } from '../../components/Icons'
import { Badge, Notice, Skeleton } from '../../components/ui'
import { isDemo } from '../../config/env'
import { useOnline } from '../../hooks/useOnline'
import { normalisePackageId } from '../../lib/qrPayload'
import type { ComplaintCategory } from '../../services/api/schemas'
import { drafts, type ComplaintDraft } from '../../services/db'
import { useVerification } from '../../services/queries'
import { emitGuide, onGuideCommand } from '../guide/events'
import { acceptFor, attachmentProblem } from './complaintRules'
import { STATE_LABEL, submitDraft } from './draftSync'
import './NewComplaintPage.css'

export const CATEGORIES: { value: ComplaintCategory; label: string; hint: string }[] = [
  { value: 'suspicious_identity', label: 'Suspicious product identity', hint: 'The result warned me, or the code looks wrong' },
  { value: 'duplicate_qr', label: 'Duplicate QR', hint: 'Several packs carry the same code' },
  { value: 'packaging_tampering', label: 'Packaging tampering', hint: 'Seal broken, re-glued or resealed' },
  { value: 'suspicious_quality', label: 'Suspicious product quality', hint: 'Smell, taste, colour or texture is off' },
  { value: 'product_mismatch', label: 'Product mismatch', hint: 'Contents do not match the label' },
  { value: 'other', label: 'Other', hint: 'Anything else' },
]

type Errors = Partial<Record<'category' | 'retailerName' | 'purchaseLocation' | 'purchaseDate' | 'description' | 'photo' | 'invoice', string>>

function validate(d: ComplaintDraft): Errors {
  const e: Errors = {}
  if (!d.category) e.category = 'Choose what went wrong.'
  if (d.retailerName.trim().length < 2) e.retailerName = 'Enter the shop name.'
  if (d.purchaseLocation.trim().length < 2) e.purchaseLocation = 'Enter where you bought it, such as the area or street.'
  if (!d.purchaseDate) e.purchaseDate = 'Enter the purchase date.'
  else if (d.purchaseDate > today()) e.purchaseDate = 'The purchase date cannot be in the future.'
  const len = d.description.trim().length
  if (len < 20) e.description = `Describe the problem in at least 20 characters (${len}/20).`
  else if (len > 2000) e.description = 'Keep the description under 2,000 characters.'
  // re-check attachments: a draft saved before these rules may hold a file the backend refuses
  const photo = attachmentProblem('photo', d.photo)
  if (photo) e.photo = photo
  const invoice = attachmentProblem('invoice', d.invoice)
  if (invoice) e.invoice = invoice
  return e
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

function newDraft(packageId: string): ComplaintDraft {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), packageId, batchId: null, productName: null, processorName: null, category: '', retailerName: '', purchaseLocation: '', purchaseDate: today(), description: '', approximateLocation: null, photo: null, photoName: null, invoice: null, invoiceName: null, state: 'draft', error: null, complaintId: null, reference: null, createdAt: now, updatedAt: now }
}

export default function NewComplaintPage() {
  const { packageId: raw = '' } = useParams()
  const packageId = normalisePackageId(raw)
  const v = useVerification(packageId)
  const online = useOnline()
  const navigate = useNavigate()
  const id = useId()
  const [d, setD] = useState<ComplaintDraft | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [locating, setLocating] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const prefilled = useRef(false)
  const form = useRef<HTMLFormElement>(null)

  // load an unsent draft for this package, or start a new one
  useEffect(() => {
    let alive = true
    drafts.forPackage(packageId).then((existing) => alive && setD(existing ?? newDraft(packageId)))
    return () => {
      alive = false
    }
  }, [packageId])

  // fill in what the verification already knows, without overwriting user input
  useEffect(() => {
    if (!d || !v.data || prefilled.current) return
    prefilled.current = true
    setD((cur) =>
      cur && {
        ...cur,
        batchId: cur.batchId ?? v.data.lotId,
        productName: cur.productName ?? (v.data.product ? v.data.product.name : null),
        processorName: cur.processorName ?? v.data.product?.processorName ?? null,
        retailerName: cur.retailerName || v.data.retailer?.name || '',
        purchaseLocation: cur.purchaseLocation || (v.data.retailer ? `${v.data.retailer.area}, Bengaluru` : ''),
        category: cur.category || (v.data.status === 'suspicious' ? 'duplicate_qr' : v.data.status !== 'verified' ? 'suspicious_identity' : ''),
      },
    )
  }, [d, v.data])

  // autosave locally (debounced) while the draft is editable
  useEffect(() => {
    if (!d || d.state === 'submitted' || d.state === 'submitting') return
    const t = setTimeout(async () => {
      await drafts.put(d)
      setSavedAt(Date.now())
    }, 500)
    return () => clearTimeout(t)
  }, [d])

  // guide command: fill a realistic sample so the judge only needs to review and submit
  useEffect(
    () =>
      onGuideCommand('fill-complaint', () =>
        setD((cur) =>
          cur && cur.state !== 'submitted'
            ? {
                ...cur,
                category: cur.category || 'suspicious_quality',
                retailerName: cur.retailerName || 'Demo Retailer 0231',
                purchaseLocation: cur.purchaseLocation || 'Malleshwaram, Bengaluru',
                description: cur.description.trim().length >= 20 ? cur.description : 'The pouch seal looked re-glued and the milk smelled sour on opening, a day before its best-before date.',
              }
            : cur,
        ),
      ),
    [],
  )

  if (!d) return <Skeleton h={480} r={20} />

  const set = <K extends keyof ComplaintDraft>(k: K, value: ComplaintDraft[K]) => {
    const next = { ...d, [k]: value, state: d.state === 'failed' ? 'draft' : d.state } as ComplaintDraft
    setD(next)
    if (errors[k as keyof Errors]) setErrors((e) => ({ ...e, [k]: validate(next)[k as keyof Errors] }))
  }

  const onFile = (kind: 'photo' | 'invoice') => (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    setErrors((x) => ({ ...x, [kind]: undefined }))
    if (!f) return
    const problem = attachmentProblem(kind, f)
    if (problem) {
      e.target.value = ''
      return setErrors((x) => ({ ...x, [kind]: problem }))
    }
    // one file per kind: a new choice replaces the previous one
    setD({ ...d, [kind]: f, [`${kind}Name`]: f.name })
  }

  const shareLocation = () => {
    if (!('geolocation' in navigator)) return toast.error('Location is not available on this device.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        // round to ~1 km so the report carries an area, not an address
        set('approximateLocation', { lat: Math.round(pos.coords.latitude * 100) / 100, lng: Math.round(pos.coords.longitude * 100) / 100, accuracyM: Math.max(1000, Math.round(pos.coords.accuracy)) })
      },
      (err) => {
        setLocating(false)
        toast.error(err.code === err.PERMISSION_DENIED ? 'Location permission was not given. Your report will be sent without it.' : 'Could not get your location.')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = validate(d)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    setD({ ...d, state: online ? 'submitting' : 'queued' })
    const result = await submitDraft(d)
    setD(result)
    // show the backend's field problems on their fields and move focus to the first one
    if (result.state === 'failed' && result.fieldErrors && Object.keys(result.fieldErrors).length) {
      setErrors(result.fieldErrors as Errors)
      const firstBad = Object.keys(result.fieldErrors)[0]
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[name="${firstBad}"]`)?.focus())
    }
    if (result.state === 'submitted' && result.complaintId) {
      emitGuide('complaint-submitted', { complaintId: result.complaintId, reference: result.reference })
      toast.success(isDemo ? 'Demo report saved on this device.' : 'Report submitted to Milk Chain.')
      navigate(`/consumer/complaints/${result.complaintId}`, { replace: true })
    } else if (result.state === 'queued') {
      toast('Saved. It will be sent automatically when you are back online.')
    }
  }

  const discard = async () => {
    await drafts.remove(d.id)
    toast('Draft deleted.')
    navigate(-1)
  }

  const fieldProps = (k: keyof Errors) => ({
    id: `${id}-${k}`,
    name: k,
    'aria-invalid': !!errors[k] || undefined,
    'aria-describedby': errors[k] ? `${id}-${k}-err` : undefined,
  })
  const err = (k: keyof Errors) =>
    errors[k] && (
      <p className="field__error" id={`${id}-${k}-err`}>
        {errors[k]}
      </p>
    )
  const st = STATE_LABEL[d.state]
  const busy = d.state === 'submitting'

  return (
    <>
      <header>
        <h1 className="cx-h1">Something Wrong With Your Product? Let Us Know.</h1>
        <p className="cx-lede">Your report goes to Milk Chain’s investigation team. It is not sent to FSSAI or any government authority.</p>
      </header>

      <div className="nc-state row" role="status" aria-live="polite">
        <Badge tone={st.tone} dot>
          {st.label}
        </Badge>
        {d.state === 'draft' && savedAt && <span className="small muted">Saved on this device</span>}
        {d.state === 'queued' && <span className="small muted">Will be sent when you are back online</span>}
      </div>
      {d.state === 'failed' && d.error && <Notice tone="danger">Submission failed: {d.error}. Your draft is kept. Fix the issue or try again.</Notice>}
      {isDemo && <Notice tone="info">Demo mode: the report is stored only in this browser. Nothing is sent to a server.</Notice>}

      <form ref={form} className="nc" onSubmit={submit} noValidate data-moo-target="complaint-form">
        <section className="card" aria-labelledby={`${id}-prod`} data-moo-target="complaint-prefill">
          <h2 id={`${id}-prod`} className="card__title">
            Product
          </h2>
          <div className="nc-grid">
            <ReadOnly label="Product ID" value={d.packageId} mono />
            <ReadOnly label="Batch ID" value={d.batchId ?? (v.isPending ? 'Loading…' : 'Unknown')} mono />
            <ReadOnly label="Product" value={d.productName ?? (v.isPending ? 'Loading…' : 'Unknown')} />
            <ReadOnly label="Processor" value={d.processorName ?? (v.isPending ? 'Loading…' : 'Unknown')} />
          </div>
          {v.isError && <p className="field__hint">Product details could not be loaded{!online ? ' while offline' : ''}. You can still send the report with the package ID.</p>}
        </section>

        <fieldset className="card nc-cats" aria-describedby={errors.category ? `${id}-category-err` : undefined}>
          <legend className="card__title">What went wrong?</legend>
          <div className="nc-cat-grid">
            {CATEGORIES.map((c) => (
              <label key={c.value} className={`nc-cat ${d.category === c.value ? 'is-on' : ''}`}>
                <input type="radio" name="category" value={c.value} checked={d.category === c.value} onChange={() => set('category', c.value)} aria-invalid={!!errors.category || undefined} />
                <span className="nc-cat__label">{c.label}</span>
                <span className="nc-cat__hint">{c.hint}</span>
              </label>
            ))}
          </div>
          {err('category')}
        </fieldset>

        <section className="card stack" aria-labelledby={`${id}-buy`}>
          <h2 id={`${id}-buy`} className="card__title">
            Where you bought it
          </h2>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-retailerName`}>
              Retailer name
            </label>
            <input className="input" {...fieldProps('retailerName')} value={d.retailerName} onChange={(e) => set('retailerName', e.target.value)} maxLength={120} autoComplete="off" />
            {err('retailerName')}
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-purchaseLocation`}>
              Purchase location
            </label>
            <input className="input" {...fieldProps('purchaseLocation')} value={d.purchaseLocation} onChange={(e) => set('purchaseLocation', e.target.value)} maxLength={160} placeholder="Area, street or landmark" />
            {err('purchaseLocation')}
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-purchaseDate`}>
              Purchase date
            </label>
            <input className="input" type="date" {...fieldProps('purchaseDate')} value={d.purchaseDate} max={today()} onChange={(e) => set('purchaseDate', e.target.value)} />
            {err('purchaseDate')}
          </div>
          <div className="nc-loc">
            {d.approximateLocation ? (
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="small">
                  <IconMap width={16} height={16} style={{ verticalAlign: '-3px' }} /> Approximate location attached (about ±{Math.round(d.approximateLocation.accuracyM / 1000)} km)
                </span>
                <button type="button" className="ibtn" onClick={() => set('approximateLocation', null)}>
                  Remove
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="ibtn" onClick={shareLocation} disabled={locating}>
                  {locating ? <span className="spinner" /> : <IconMap width={16} height={16} />} Share my approximate location
                </button>
                <p className="field__hint">Optional. Rounded to about 1 km. Only sent if you choose to share it.</p>
              </>
            )}
          </div>
        </section>

        <section className="card stack" aria-labelledby={`${id}-desc-h`}>
          <h2 id={`${id}-desc-h`} className="card__title">
            Tell us what happened
          </h2>
          <div className="field">
            <label className="field__label" htmlFor={`${id}-description`}>
              Description
            </label>
            <textarea className="textarea" {...fieldProps('description')} rows={5} value={d.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} placeholder="What did you notice? When did you open it? Was the seal or print unusual?" />
            <p className="field__hint">{d.description.trim().length} / 2000</p>
            {err('description')}
          </div>
          <FileField label="Photograph" hint="Optional · one JPEG, PNG or WebP photo, up to 5 MB" name="photo" id={`${id}-photo`} accept={acceptFor('photo')} fileName={d.photoName} preview={d.photo} onChange={onFile('photo')} onClear={() => setD({ ...d, photo: null, photoName: null })} error={err('photo')} />
          <FileField label="Invoice or receipt" hint="Optional · one JPEG, PNG, WebP or PDF, up to 5 MB" name="invoice" id={`${id}-invoice`} accept={acceptFor('invoice')} fileName={d.invoiceName} onChange={onFile('invoice')} onClear={() => setD({ ...d, invoice: null, invoiceName: null })} error={err('invoice')} />
        </section>

        <div className="cx-actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'Submitting…' : online ? 'Submit report' : 'Save and send when online'}
          </Button>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <Link to={`/verify/${d.packageId}`} className="cx-link-btn">
              Back to product
            </Link>
            <button type="button" className="cx-link-btn" style={{ color: 'var(--danger)' }} onClick={discard}>
              Delete draft
            </button>
          </div>
        </div>
      </form>
    </>
  )
}

function ReadOnly({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const id = useId()
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className={`input ${mono ? 'mono' : ''}`} value={value} readOnly />
    </div>
  )
}

function FileField(p: { label: string; hint: string; name: string; id: string; accept: string; fileName: string | null; preview?: Blob | null; onChange: (e: ChangeEvent<HTMLInputElement>) => void; onClear: () => void; error: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!p.preview || !p.preview.type.startsWith('image/')) return setUrl(null)
    const u = URL.createObjectURL(p.preview)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [p.preview])
  return (
    <div className="field">
      <span className="field__label" id={`${p.id}-label`}>
        {p.label}
      </span>
      {p.fileName ? (
        <div className="nc-file">
          {url ? <img src={url} alt="" /> : <IconUpload width={20} height={20} />}
          <span className="nc-file__name">{p.fileName}</span>
          <button type="button" className="ibtn ibtn--icon" onClick={p.onClear} aria-label={`Remove ${p.label.toLowerCase()}`}>
            <IconClose width={16} height={16} />
          </button>
        </div>
      ) : (
        <label className="nc-upload" htmlFor={p.id}>
          <IconUpload width={20} height={20} />
          <span>{p.hint}</span>
        </label>
      )}
      <input id={p.id} name={p.name} type="file" accept={p.accept} className="visually-hidden" onChange={p.onChange} aria-labelledby={`${p.id}-label`} />
      {p.error}
    </div>
  )
}
