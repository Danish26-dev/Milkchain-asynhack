import { z } from 'zod'
import type { ComplaintRecord } from '../domain/types.ts'
import type { World } from '../store/world.ts'
import { nearest } from '../lib/geo.ts'
import { sha256Hex } from '../package-identity/tokens.ts'

/**
 * Consumer complaints. Personal and confidential complaint content stays in this
 * off-chain store; nothing here is ever written to a public blockchain.
 */
export const NewComplaintInput = z.object({
  // Case-insensitive like every other route; an unknown id is still accepted (a counterfeit may carry an invented one).
  packageId: z.string().trim().regex(/^MC-PKG-\d{6}$/i, 'expected a package id like MC-PKG-000123').transform((s) => s.toUpperCase()),
  batchId: z.string().nullable().default(null),
  category: z.enum(['suspicious_identity', 'duplicate_qr', 'packaging_tampering', 'suspicious_quality', 'product_mismatch', 'other']),
  retailerName: z.string().trim().min(2).max(120),
  purchaseLocation: z.string().trim().min(2).max(160),
  purchaseDate: z.string().min(1).max(40),
  description: z.string().trim().min(20).max(2000),
  approximateLocation: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracyM: z.number().min(0) }).nullable().default(null),
  clientDraftId: z.string().min(1).max(100),
})
export type NewComplaintInput = z.infer<typeof NewComplaintInput>

export type UploadedFile = { kind: 'photo' | 'invoice'; mime: string; buffer: Buffer }

const MAX_MATCH_KM = 1.5
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Resolves free-text retailer details to a known retailer, or null. Never guesses loosely. */
export function matchRetailer(world: World, retailerName: string, purchaseLocation: string, location: NewComplaintInput['approximateLocation']): string | null {
  const retailers = world.retailers()
  const name = norm(retailerName)
  const byName = retailers.find((r) => norm(r.name) === name || norm(r.id) === name || name.includes(norm(r.id)))
  if (byName) return byName.id
  const place = norm(`${retailerName} ${purchaseLocation}`)
  const byArea = retailers.filter((r) => place.includes(norm(r.location.area)))
  if (byArea.length === 1) return byArea[0].id
  if (location) {
    const near = nearest(location, retailers, MAX_MATCH_KM)
    if (near) return near.item.id
  }
  return null
}

export type SubmitResult = { complaint: ComplaintRecord; created: boolean }

export function submitComplaint(world: World, raw: unknown, files: UploadedFile[] = [], now: Date = new Date()): SubmitResult {
  const input = NewComplaintInput.parse(raw)

  // Idempotent on the client draft id so offline retries cannot create duplicates.
  const existingId = world.draftIndex.get(input.clientDraftId)
  if (existingId) {
    const existing = world.complaints.find((c) => c.id === existingId)
    if (existing) return { complaint: existing, created: false }
  }

  const pkg = world.packages.get(input.packageId)
  const lot = pkg ? world.lots.get(pkg.lotId) : undefined
  const n = world.nextComplaintNumber()
  const at = now.toISOString()

  const complaint: ComplaintRecord = {
    id: `CMP-${String(n).padStart(6, '0')}`,
    reference: `MC-C-2026-${String(n).padStart(4, '0')}`,
    clientDraftId: input.clientDraftId,
    packageId: input.packageId,
    batchId: input.batchId ?? lot?.id ?? null,
    lotId: lot?.id ?? null,
    category: input.category,
    retailerName: input.retailerName,
    matchedRetailerId: matchRetailer(world, input.retailerName, input.purchaseLocation, input.approximateLocation),
    purchaseLocation: input.purchaseLocation,
    purchaseDate: input.purchaseDate,
    description: input.description,
    approximateLocation: input.approximateLocation,
    attachments: files.map((f) => ({ kind: f.kind, mime: f.mime, bytes: f.buffer.byteLength, sha256: sha256Hex(f.buffer) })),
    submittedAt: at,
    status: 'received',
    caseId: null,
    updates: [{ at, message: 'Report received by Milk Chain. It has not been forwarded to any food-safety authority.' }],
    provenance: 'offchain',
  }
  world.complaints.push(complaint)
  world.draftIndex.set(input.clientDraftId, complaint.id)
  world.log({
    type: 'supply_chain_event',
    title: `Consumer complaint ${complaint.reference} received`,
    at,
    actor: 'consumer',
    ensName: null,
    // Deliberately no description, contact or photo data: activity may be shown publicly.
    details: { complaintId: complaint.id, packageId: complaint.packageId, category: complaint.category },
  })
  return { complaint, created: true }
}
