import { useEffect } from 'react'
import { toast } from 'sonner'
import { env } from '../../config/env'
import { api } from '../../services/api'
import type { NewComplaint } from '../../services/api/schemas'
import { ApiError } from '../../services/api/types'
import { drafts, myComplaints, type ComplaintDraft } from '../../services/db'
import { submissionProblems } from './complaintRules'

export function draftToComplaint(d: ComplaintDraft): NewComplaint {
  if (!d.category) throw new Error('Category missing')
  return {
    packageId: d.packageId,
    batchId: d.batchId,
    category: d.category,
    retailerName: d.retailerName.trim(),
    purchaseLocation: d.purchaseLocation.trim(),
    purchaseDate: d.purchaseDate,
    description: d.description.trim(),
    approximateLocation: d.approximateLocation,
    clientDraftId: d.id,
  }
}

const inFlight = new Set<string>()

/**
 * Sends one draft. Network failures move it to "queued" (waiting for connection);
 * any other failure marks it "failed" with the reason. The draft is never deleted
 * until the backend has returned a complaint record.
 */
export async function submitDraft(d: ComplaintDraft): Promise<ComplaintDraft> {
  if (inFlight.has(d.id)) return d
  if (!navigator.onLine) {
    const queued = { ...d, state: 'queued' as const, error: null }
    await drafts.put(queued)
    return queued
  }
  inFlight.add(d.id)
  try {
    await drafts.put({ ...d, state: 'submitting', error: null })
    const c = await api.submitComplaint(draftToComplaint(d), { photo: d.photo, invoice: d.invoice })
    const done: ComplaintDraft = { ...d, state: 'submitted', error: null, fieldErrors: null, complaintId: c.id, reference: c.reference }
    await drafts.put(done)
    await myComplaints.put({ id: c.id, reference: c.reference, packageId: c.packageId, productName: d.productName, submittedAt: c.submittedAt, demo: env.mode === 'demo' })
    return done
  } catch (e) {
    const network = e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout')
    const p = network ? null : submissionProblems(e)
    const next: ComplaintDraft = { ...d, state: network ? 'queued' : 'failed', error: p ? (p.general ?? 'Some fields need attention.') : null, fieldErrors: p?.fields ?? null }
    await drafts.put(next)
    return next
  } finally {
    inFlight.delete(d.id)
  }
}

/** Sends drafts the user already chose to submit, whenever the device is (back) online. */
export function useDraftSync() {
  useEffect(() => {
    const flush = async () => {
      if (!navigator.onLine) return
      const queued = (await drafts.all()).filter((d) => d.state === 'queued')
      if (!queued.length) return
      const results = await Promise.all(queued.map(submitDraft))
      const sent = results.filter((r) => r.state === 'submitted').length
      if (sent) toast.success(`Back online: ${sent} report${sent > 1 ? 's' : ''} submitted.`)
      const failed = results.filter((r) => r.state === 'failed').length
      if (failed) toast.error(`${failed} report${failed > 1 ? 's' : ''} could not be submitted. Open Reports to retry.`)
      window.dispatchEvent(new Event('mc:drafts-changed'))
    }
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
  }, [])
}

export const STATE_LABEL: Record<ComplaintDraft['state'], { label: string; tone: 'neutral' | 'yellow' | 'blue' | 'green' | 'red' }> = {
  draft: { label: 'Saved locally', tone: 'neutral' },
  queued: { label: 'Waiting for connection', tone: 'yellow' },
  submitting: { label: 'Submission pending', tone: 'blue' },
  submitted: { label: 'Successfully submitted', tone: 'green' },
  failed: { label: 'Submission failed', tone: 'red' },
}
