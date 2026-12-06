import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import type { Config } from './config.ts'
import { AppState } from './state.ts'
import { buildRouter } from './api/routes.ts'
import { errorHandler, notFound } from './api/middleware.ts'
import { AgentDirectory, type EnsReader } from './api/agents.ts'
import type { ChainRecords } from './integrations/chain-records.ts'

export type AppDeps = {
  /** ENS reader. Defaults to live Sepolia resolution; tests inject a stub so they never touch the network. */
  ens?: EnsReader
  /** Committed transaction log. Defaults to docs/deployments.json. */
  chain?: ChainRecords
}

async function liveEns(): Promise<EnsReader> {
  const { ensAddress, ensText } = await import('./integrations/ens/resolve.ts')
  return { address: ensAddress, text: ensText }
}

export async function createApp(config: Config, deps: AppDeps = {}): Promise<{ app: Express; state: AppState }> {
  const state = new AppState(config, deps.chain)
  // The investigator runs once at start so the case list is populated for judging.
  state.runAnalysis()
  const directory = new AgentDirectory(deps.ens ?? (await liveEns()))

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet())
  const origins = config.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || origins.includes(origin)),
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'Idempotency-Key', 'Accept', 'Mcp-Session-Id', 'Mcp-Protocol-Version'],
      exposedHeaders: ['Mcp-Session-Id'],
      maxAge: 600,
    }),
  )
  app.use('/api', buildRouter(state, directory))
  app.use(notFound)
  app.use(errorHandler)
  return { app, state }
}
