import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { env, type AppMode } from '../config/env'
import type { Complaint, ComplaintCategory, VerificationStatus } from './api/schemas'

/**
 * On-device storage for the consumer PWA. Nothing here leaves the device
 * unless the user submits a report. Consumers have no account and no wallet;
 * their history lives only in this browser.
 */

/**
 * One package this device verified. `mode` records which data source answered, so the history only
 * lists packages that exist in the current one (a demo ID asked of the live backend is "unknown").
 * Records saved before the field existed have no mode and are treated as demo.
 */
export type ScanRecord = { packageId: string; status: VerificationStatus; productName: string | null; lotId: string | null; at: string; mode?: AppMode }

export type DraftState = 'draft' | 'queued' | 'submitting' | 'submitted' | 'failed'

export type ComplaintDraft = {
  id: string
  packageId: string
  batchId: string | null
  productName: string | null
  processorName: string | null
  category: ComplaintCategory | ''
  retailerName: string
  purchaseLocation: string
  purchaseDate: string
  description: string
  approximateLocation: { lat: number; lng: number; accuracyM: number } | null
  photo: Blob | null
  photoName: string | null
  invoice: Blob | null
  invoiceName: string | null
  state: DraftState
  error: string | null
  /** Per-field problems the backend reported for the last failed submission (400 issues). */
  fieldErrors?: Partial<Record<string, string>> | null
  complaintId: string | null
  reference: string | null
  createdAt: string
  updatedAt: string
}

export type MyComplaint = { id: string; reference: string; packageId: string; productName: string | null; submittedAt: string; demo: boolean }

interface MilkChainDB extends DBSchema {
  scans: { key: string; value: ScanRecord; indexes: { at: string } }
  drafts: { key: string; value: ComplaintDraft; indexes: { updatedAt: string } }
  myComplaints: { key: string; value: MyComplaint; indexes: { submittedAt: string } }
  /** Demo mode only: complaints the user filed against the demo adapter. */
  demoComplaints: { key: string; value: Complaint }
}

let dbp: Promise<IDBPDatabase<MilkChainDB>> | null = null

export function db() {
  if (!dbp) {
    dbp = openDB<MilkChainDB>('milkchain', 1, {
      upgrade(d) {
        d.createObjectStore('scans', { keyPath: 'packageId' }).createIndex('at', 'at')
        d.createObjectStore('drafts', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
        d.createObjectStore('myComplaints', { keyPath: 'id' }).createIndex('submittedAt', 'submittedAt')
        d.createObjectStore('demoComplaints', { keyPath: 'id' })
      },
    })
  }
  return dbp
}

export const scans = {
  async put(r: ScanRecord) {
    await (await db()).put('scans', r)
  },
  /** Recent verifications from the data source this page is using (demo or live). */
  async recent(limit = 50) {
    const all = await (await db()).getAllFromIndex('scans', 'at')
    return all
      .reverse()
      .filter((s) => (s.mode ?? 'demo') === env.mode)
      .slice(0, limit)
  },
  async clear() {
    await (await db()).clear('scans')
  },
}

export const drafts = {
  async get(id: string) {
    return (await db()).get('drafts', id)
  },
  async put(d: ComplaintDraft) {
    await (await db()).put('drafts', { ...d, updatedAt: new Date().toISOString() })
  },
  async all() {
    return (await (await db()).getAllFromIndex('drafts', 'updatedAt')).reverse()
  },
  async forPackage(packageId: string) {
    return (await drafts.all()).find((d) => d.packageId === packageId && d.state !== 'submitted')
  },
  async remove(id: string) {
    await (await db()).delete('drafts', id)
  },
}

export const myComplaints = {
  async put(c: MyComplaint) {
    await (await db()).put('myComplaints', c)
  },
  async all() {
    return (await (await db()).getAllFromIndex('myComplaints', 'submittedAt')).reverse()
  },
}

export const demoComplaintStore = {
  async put(c: Complaint) {
    await (await db()).put('demoComplaints', c)
  },
  async get(id: string) {
    return (await db()).get('demoComplaints', id)
  },
}

export async function clearAllLocalData() {
  const d = await db()
  await Promise.all([d.clear('scans'), d.clear('drafts'), d.clear('myComplaints'), d.clear('demoComplaints')])
}
