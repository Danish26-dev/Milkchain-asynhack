import { timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import type { Config } from '../config.ts'
import { PolicyError } from '../agents/roles.ts'
import { UnknownPackageError } from '../package-identity/scans.ts'
import multer from 'multer'
import { SiweError, type SiweAuth } from '../auth/siwe.ts'

export type ApiRole = 'administrator' | 'food_safety_officer' | 'processor'

export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly code = 'error') {
    super(message)
  }
}

const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/**
 * Role authentication. Two accepted credentials, both as `Authorization: Bearer <credential>`:
 *   - a wallet session token from Sign-In with Ethereum (`mcs1.…`, see src/auth/siwe.ts), whose
 *     roles come from the signing address. This is what the browser should use.
 *   - an interim static API key (also accepted as X-API-Key), for scripts and the operator only.
 * Final authority over sensitive operations is the on-chain governed account, not this check.
 */
export function requireRole(config: Config, auth: SiweAuth | null, ...roles: ApiRole[]) {
  const keys: Record<ApiRole, string> = { administrator: config.ADMIN_API_KEY, food_safety_officer: config.OFFICER_API_KEY, processor: config.PROCESSOR_API_KEY }
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.get('authorization')?.replace(/^Bearer\s+/i, '') ?? req.get('x-api-key') ?? ''
    if (!header) return next(new HttpError(401, 'Authentication required.', 'unauthenticated'))
    if (header.startsWith('mcs1.')) {
      const session = auth?.read(header) ?? null
      if (!session) return next(new HttpError(401, 'Session expired or invalid. Sign in again.', 'session_invalid'))
      res.locals.session = session
      const granted = roles.find((r) => session.roles.includes(r))
      // Who acted, for audit records: the role and the signing wallet.
      res.locals.actor = granted ? `${granted} (${session.address})` : undefined
      return next(granted ? undefined : new HttpError(403, 'Your wallet does not hold a role permitted to perform this action.', 'forbidden'))
    }
    // Administrators may do anything a listed role can. Record which key was actually used.
    const matched = [...new Set<ApiRole>([...roles, 'administrator'])].find((r) => safeEq(header, keys[r]))
    res.locals.actor = matched ? `${matched} (API key)` : undefined
    next(matched ? undefined : new HttpError(403, 'Your role is not permitted to perform this action.', 'forbidden'))
  }
}

/** Fixed-window in-memory limiter for public write endpoints. Per-IP, per-bucket. */
export function rateLimit(opts: { windowMs: number; max: number; bucket: string }) {
  const hits = new Map<string, { n: number; reset: number }>()
  let sweepAt = 0
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now()
    // Drop expired windows once per window so the map does not grow with every distinct IP.
    if (now >= sweepAt) {
      for (const [k, v] of hits) if (v.reset <= now) hits.delete(k)
      sweepAt = now + opts.windowMs
    }
    const key = `${opts.bucket}:${req.ip}`
    const h = hits.get(key)
    if (!h || h.reset <= now) {
      hits.set(key, { n: 1, reset: now + opts.windowMs })
      return next()
    }
    if (++h.n > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((h.reset - now) / 1000)))
      return next(new HttpError(429, 'Too many requests. Please try again shortly.', 'rate_limited'))
    }
    next()
  }
}

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, 'Route not found.', 'not_found'))
}

/**
 * Error body is always `{ message, code }`, which the frontend adapter reads.
 * Express recognises an error handler only by its four-parameter signature, so `_next` must stay.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return void res.status(err.status).json({ message: err.message, code: err.code })
  if (err instanceof ZodError) {
    return void res.status(400).json({ message: 'Request validation failed.', code: 'validation_failed', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) })
  }
  if (err instanceof UnknownPackageError) return void res.status(404).json({ message: err.message, code: 'unknown_package' })
  if (err instanceof PolicyError) return void res.status(403).json({ message: err.message, code: err.code })
  if (err instanceof SiweError) return void res.status(err.code === 'rate_limited' ? 429 : 401).json({ message: err.message, code: err.code })
  if ((err as { code?: string }).code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ message: 'Attachment is too large (max 5 MB).', code: 'file_too_large' })
  if (err instanceof multer.MulterError) return void res.status(400).json({ message: `Invalid upload: ${err.message}. Send at most one "photo" and one "invoice".`, code: 'bad_upload' })
  if ((err as { type?: string }).type === 'entity.parse.failed') return void res.status(400).json({ message: 'Malformed JSON body.', code: 'bad_json' })
  if ((err as { type?: string }).type === 'entity.too.large') return void res.status(413).json({ message: 'Request body is too large.', code: 'body_too_large' })
  // Other client errors raised by body parsers / busboy (malformed multipart, bad encoding) carry a 4xx status.
  const status = (err as { status?: number; statusCode?: number }).status ?? (err as { statusCode?: number }).statusCode
  if (typeof status === 'number' && status >= 400 && status < 500) return void res.status(status).json({ message: err instanceof Error ? err.message : 'Bad request.', code: 'bad_request' })
  console.error('[unhandled]', err instanceof Error ? err.stack : err)
  res.status(500).json({ message: 'Internal server error.', code: 'internal' })
}
