import { describe, expect, it } from 'vitest'
import { ApiError } from '../../services/api/types'
import { acceptFor, attachmentProblem, submissionProblems } from './complaintRules'

const file = (type: string, mb: number) => ({ type, size: Math.round(mb * 1024 * 1024) })

describe('complaint attachments', () => {
  it('accepts jpeg, png and webp photos and also pdf invoices, up to 5 MB', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp']) expect(attachmentProblem('photo', file(t, 4.9))).toBeNull()
    expect(attachmentProblem('invoice', file('application/pdf', 5))).toBeNull()
    expect(attachmentProblem('photo', null)).toBeNull()
  })
  it('rejects the types the backend answers 415 for', () => {
    expect(attachmentProblem('photo', file('image/heic', 1))).toMatch(/JPEG, PNG or WebP/)
    expect(attachmentProblem('photo', file('image/gif', 1))).toMatch(/JPEG/)
    expect(attachmentProblem('photo', file('application/pdf', 1))).toMatch(/photo/)
    expect(attachmentProblem('invoice', file('text/plain', 1))).toMatch(/PDF/)
  })
  it('rejects files over 5 MB, which the backend answers 413 for', () => {
    expect(attachmentProblem('invoice', file('application/pdf', 6))).toMatch(/5 MB/)
    expect(attachmentProblem('photo', file('image/jpeg', 5.01))).toMatch(/5 MB/)
  })
  it('limits the pickers to the same types', () => {
    expect(acceptFor('photo')).toBe('image/jpeg,image/png,image/webp')
    expect(acceptFor('invoice')).toBe('image/jpeg,image/png,image/webp,application/pdf')
  })
})

describe('submission errors', () => {
  it('maps 400 issues onto their form fields by name', () => {
    const e = new ApiError('http', 'Validation failed.', { status: 400, issues: [{ path: 'description', message: 'Too short' }, { path: 'purchaseDate', message: 'In the future' }] })
    expect(submissionProblems(e)).toEqual({ fields: { description: 'Too short', purchaseDate: 'In the future' }, general: null })
  })
  it('keeps issues for fields the form does not have as a general message', () => {
    const e = new ApiError('http', 'Validation failed.', { status: 400, issues: [{ path: 'packageId', message: 'Unknown package' }] })
    expect(submissionProblems(e)).toEqual({ fields: {}, general: 'packageId: Unknown package' })
  })
  it('explains 413 and 415 instead of a raw status', () => {
    expect(submissionProblems(new ApiError('http', 'x', { status: 415 })).general).toMatch(/file type/)
    expect(submissionProblems(new ApiError('http', 'x', { status: 413 })).general).toMatch(/larger than 5 MB/)
  })
  it('falls back to the backend message', () => {
    expect(submissionProblems(new ApiError('http', 'Rate limited.', { status: 429 })).general).toBe('Rate limited.')
  })
})
