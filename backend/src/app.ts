import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import type { Config } from './config.ts'
import { AppState } from './state.ts'
import { buildRouter } from './api/routes.ts'
import { errorHandler, notFound } from './api/middleware.ts'

export function createApp(config: Config): { app: Express; state: AppState } {
  const state = new AppState(config)
  // The investigator runs once at start so the case list is populated for judging.
  state.runAnalysis()

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet())
  const origins = config.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || origins.includes(origin)),
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'Idempotency-Key'],
      maxAge: 600,
    }),
  )
  app.use('/api', buildRouter(state))
  app.use(notFound)
  app.use(errorHandler)
  return { app, state }
}
