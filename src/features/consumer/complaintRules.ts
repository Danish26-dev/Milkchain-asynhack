import { ApiError } from '../../services/api/types'

/**
 * Complaint attachment and validation rules, matching the backend (docs/API.md "Complaints"):
 * jpeg, png or webp photos, jpeg/png/webp/pdf invoices, at most 5 MB each, one of each. The backend
 * rejects anything else (415 type, 413 size) and fails the whole complaint, so we check first.
 */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const ATTACHMENT_TYPES = { photo: IMAGE_TYPES, invoice: [...IMAGE_TYPES, 'application/pdf'] } as const
export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024

export type AttachmentKind = keyof typeof ATTACHMENT_TYPES

/** Value for the file input's accept attribute. iOS converts HEIC photos to JPEG for these. */
export const acceptFor = (kind: AttachmentKind) => ATTACHMENT_TYPES[kind].join(',')

/** Returns a plain-language problem with the file, or null when it can be sent. */
export function attachmentProblem(kind: AttachmentKind, f: Pick<Blob, 'type' | 'size'> | null | undefined): string | null {
  if (!f) return null
  if (!(ATTACHMENT_TYPES[kind] as readonly string[]).includes(f.type)) return kind === 'photo' ? 'Use a JPEG, PNG or WebP photo.' : 'Use a JPEG, PNG or WebP image, or a PDF.'
  if (f.size > ATTACHMENT_MAX_BYTES) return 'The file must be 5 MB or smaller.'
  return null
}

/** Form fields the backend can name in a 400's issues[].path. */
export const COMPLAINT_FIELDS = ['category', 'retailerName', 'purchaseLocation', 'purchaseDate', 'description', 'photo', 'invoice'] as const
export type ComplaintField = (typeof COMPLAINT_FIELDS)[number]

/**
 * Turns a failed submission into field errors and a general message. 400 issues map onto their
 * fields by name; 413/415 explain the attachment rules; anything else stays a general message.
 */
export function submissionProblems(e: unknown): { fields: Partial<Record<ComplaintField, string>>; general: string | null } {
  if (!(e instanceof ApiError)) return { fields: {}, general: e instanceof Error ? e.message : 'The report could not be submitted.' }
  if (e.status === 415) return { fields: {}, general: 'An attachment has a file type Milk Chain does not accept. Use a JPEG, PNG or WebP photo, or a PDF invoice.' }
  if (e.status === 413) return { fields: {}, general: 'An attachment is larger than 5 MB. Choose a smaller file.' }
  const fields: Partial<Record<ComplaintField, string>> = {}
  const other: string[] = []
  for (const i of e.issues ?? []) {
    const key = i.path.split('.').pop() as ComplaintField
    if ((COMPLAINT_FIELDS as readonly string[]).includes(key)) fields[key] = i.message
    else other.push(i.path ? `${i.path}: ${i.message}` : i.message)
  }
  const general = Object.keys(fields).length && !other.length ? null : other.length ? other.join(' ') : e.message
  return { fields, general }
}
