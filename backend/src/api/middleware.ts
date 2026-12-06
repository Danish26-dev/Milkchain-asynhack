import { timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import type { Config } from '../config.ts'
import { PolicyError } from '../agents/roles.ts'
import { UnknownPackageError } from '../package-identity/scans.ts'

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
 * Interim role authentication via static API keys (Bearer or X-API-Key).
 * Replace with SIWE sessions bound to wallet roles before any real deployment
 * (docs/API.md "Authentication"). Final authority over sensitive operations is the
 * on-chain governed account, not this check.
 */
export function requireRole(config: Config, ...roles: ApiRole[]) {
  const keys: Record<ApiRole, string> = { administrator: config.ADMIN_API_KEY, food_safety_officer: config.OFFICER_API_KEY, processor: config.PROCESSOR_API_KEY }
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.get('authorization')?.replace(/^Bearer\s+/i, '') ?? req.get('x-api-key') ?? ''
    if (!header) return next(new HttpError(401, 'Authentication required.', 'unauthenticated'))
    // Administrators may do anything a listed role can.
    const ok = [...new Set<ApiRole>([...roles, 'administrator'])].some((r) => safeEq(header, keys[r]))
    next(ok ? undefined : new HttpError(403, 'Your role is not permitted to perform this action.', 'forbidden'))
  }
}

/** Fixed-window in-memory limiter for public write endpoints. Per-IP, per-bucket. */
export function rateLimit(opts: { windowMs: number; max: number; bucket: string }) {
  const hits = new Map<string, { n: number; reset: number }>()
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now()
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
  if ((err as { code?: string }).code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ message: 'Attachment is too large (max 5 MB).', code: 'file_too_large' })
  if ((err as { type?: string }).type === 'entity.parse.failed') return void res.status(400).json({ message: 'Malformed JSON body.', code: 'bad_json' })
  console.error('[unhandled]', err instanceof Error ? err.stack : err)
  res.status(500).json({ message: 'Internal server error.', code: 'internal' })
}
