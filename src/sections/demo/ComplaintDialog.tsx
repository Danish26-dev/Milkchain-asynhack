import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { IconCheck, IconClose, IconUpload } from '../../components/Icons'
import { PURCHASE_AREAS } from '../../data/demo'
import './ComplaintDialog.css'

type Props = { open: boolean; onClose: () => void; packageId: string; batchId: string }

type Values = { retailer: string; location: string; description: string }
type Errors = Partial<Record<keyof Values | 'image', string>>

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const EMPTY: Values = { retailer: '', location: '', description: '' }

function validate(v: Values): Errors {
  const e: Errors = {}
  if (v.retailer.trim().length < 2) e.retailer = 'Enter the shop or retailer name.'
  if (!v.location) e.location = 'Select where you bought the product.'
  const d = v.description.trim()
  if (d.length < 20) e.description = `Describe the issue in at least 20 characters (${d.length}/20).`
  else if (d.length > 1000) e.description = 'Keep the description under 1,000 characters.'
  return e
}

export function ComplaintDialog({ open, onClose, packageId, batchId }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [values, setValues] = useState<Values>(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [image, setImage] = useState<{ name: string; url: string } | null>(null)
  const [reference, setReference] = useState<string | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // release the preview URL when it changes or the dialog unmounts
  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image])

  const reset = () => {
    setValues(EMPTY)
    setErrors({})
    setImage(null)
    setReference(null)
  }

  const close = () => {
    onClose()
    // let the close animation finish before clearing
    setTimeout(reset, 200)
  }

  const set = (k: keyof Values) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const next = { ...values, [k]: e.target.value }
    setValues(next)
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: validate(next)[k] }))
  }

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    setErrors((p) => ({ ...p, image: undefined }))
    if (!file) return setImage(null)
    if (!file.type.startsWith('image/')) {
      e.target.value = ''
      return setErrors((p) => ({ ...p, image: 'Attach an image file (JPG, PNG or WebP).' }))
    }
    if (file.size > MAX_IMAGE_BYTES) {
      e.target.value = ''
      return setErrors((p) => ({ ...p, image: 'Image must be 5 MB or smaller.' }))
    }
    setImage({ name: file.name, url: URL.createObjectURL(file) })
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const found = validate(values)
    setErrors(found)
    const first = (Object.keys(found) as (keyof Errors)[])[0]
    if (first) {
      ref.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    setReference(`DEMO-RPT-${Math.floor(1000 + Math.random() * 9000)}`)
  }

  const fieldProps = (k: keyof Values) => ({
    id: `${id}-${k}`,
    name: k,
    value: values[k],
    onChange: set(k),
    'aria-invalid': !!errors[k] || undefined,
    'aria-describedby': errors[k] ? `${id}-${k}-err` : undefined,
  })

  const err = (k: keyof Errors) =>
    errors[k] && (
      <p className="cf__error" id={`${id}-${k}-err`}>
        {errors[k]}
      </p>
    )

  return (
    <dialog ref={ref} className="cf" aria-labelledby={`${id}-title`} onClose={() => open && close()} onClick={(e) => e.target === ref.current && close()}>
      <div className="cf__panel">
        <header className="cf__head">
          <div>
            <p className="sim-badge">Demo form · nothing is submitted</p>
            <h2 id={`${id}-title`}>{reference ? 'Report recorded in this demo' : 'Report a Suspicious Product'}</h2>
          </div>
          <button className="cf__close" onClick={close} aria-label="Close">
            <IconClose width={20} height={20} />
          </button>
        </header>

        {reference ? (
          <div className="cf__done" role="status">
            <span className="cf__done-icon">
              <IconCheck width={26} height={26} strokeWidth={2.2} />
            </span>
            <p className="cf__ref mono">{reference}</p>
            <p>
              This demonstration stored your report only in this browser tab and sent nothing. In a live deployment, the report would be linked to package <span className="mono">{packageId}</span> and batch <span className="mono">{batchId}</span> and queued for review in Milk Chain's investigation workflow.
            </p>
            <p className="cf__fine">This is not a complaint to FSSAI or any other authority. To report a food-safety concern officially, use the authority's own channels.</p>
            <Button onClick={close}>Close</Button>
          </div>
        ) : (
          <form className="cf__form" onSubmit={submit} noValidate>
            <div className="cf__row">
              <div className="cf__field">
                <label htmlFor={`${id}-pkg`}>Product ID</label>
                <input id={`${id}-pkg`} className="mono" value={packageId} readOnly />
              </div>
              <div className="cf__field">
                <label htmlFor={`${id}-batch`}>Batch ID</label>
                <input id={`${id}-batch`} className="mono" value={batchId} readOnly />
              </div>
            </div>

            <div className="cf__field">
              <label htmlFor={`${id}-retailer`}>
                Retailer details <span aria-hidden="true">*</span>
              </label>
              <input {...fieldProps('retailer')} placeholder="Shop name, street or landmark" autoComplete="off" maxLength={120} required />
              {err('retailer')}
            </div>

            <div className="cf__field">
              <label htmlFor={`${id}-location`}>
                Purchase location <span aria-hidden="true">*</span>
              </label>
              <select {...fieldProps('location')} required>
                <option value="">Select an area in Bengaluru</option>
                {PURCHASE_AREAS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              {err('location')}
            </div>

            <div className="cf__field">
              <label htmlFor={`${id}-description`}>
                Issue description <span aria-hidden="true">*</span>
              </label>
              <textarea {...fieldProps('description')} rows={4} placeholder="What looked or tasted wrong? Was the seal, print or code unusual?" maxLength={1000} required />
              {err('description')}
            </div>

            <div className="cf__field">
              <span className="cf__label" id={`${id}-image-label`}>
                Photo of the package <span className="cf__optional">(optional)</span>
              </span>
              <label className="cf__upload" htmlFor={`${id}-image`}>
                {image ? <img src={image.url} alt="Selected package photo preview" /> : <IconUpload width={22} height={22} />}
                <span>{image ? image.name : 'Choose an image · JPG, PNG or WebP, up to 5 MB'}</span>
              </label>
              <input
                id={`${id}-image`}
                name="image"
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={onFile}
                aria-labelledby={`${id}-image-label`}
                aria-describedby={errors.image ? `${id}-image-err` : undefined}
              />
              {err('image')}
            </div>

            <div className="cf__actions">
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Submit demo report</Button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  )
}
