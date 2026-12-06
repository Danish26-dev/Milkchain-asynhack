import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import type { Config } from './config.ts'
import { AppState } from './state.ts'
import { buildRouter } from './api/routes.ts'
import { errorHandler, notFound } from './api/middleware.ts'
import { AgentDirectory, type EnsReader } from './api/agents.ts'
import type { ChainRecords } from './integrations/chain-records.ts'
import { Narrator, vertexGenerate, type Generate } from './investigation/narrator.ts'
import { ChainVerifier, type ChainVerifierLike } from './integrations/chain-verifier.ts'

export type AppDeps = {
  /** ENS reader. Defaults to live Sepolia resolution; tests inject a stub so they never touch the network. */
  ens?: EnsReader
  /** Committed transaction log. Defaults to docs/deployments.json. */
  chain?: ChainRecords
  /** Text generator for case narration. Defaults to Gemini on Vertex AI when GEMINI_ENABLED=true. */
  generate?: Generate | null
  /** Live Sepolia reader. Defaults to a ChainVerifier outside tests; tests inject one or pass null. */
  verifier?: ChainVerifierLike | null
}

async function defaultGenerator(config: Config): Promise<Generate | null> {
  if (config.GEMINI_ENABLED !== 'true') return null
  if (!config.GOOGLE_CLOUD_PROJECT) throw new Error('GEMINI_ENABLED=true needs GOOGLE_CLOUD_PROJECT')
  return vertexGenerate(config.GOOGLE_CLOUD_PROJECT, config.GOOGLE_CLOUD_LOCATION, config.GEMINI_MODEL)
}

/**
 * Live ENS reader. Agent discovery scans the subname registry's events starting at the block it was
 * deployed in, taken from the committed transaction log (docs/deployments.json).
 */
async function liveEns(state: AppState): Promise<EnsReader> {
  const { liveEnsReader } = await import('./integrations/ens/fleet.ts')
  const deploy = state.chain.entries.find((e) => e.step.startsWith('Deploy subname registry proxy') && e.status === 'success' && e.block)
  if (!deploy?.block) throw new Error('docs/deployments.json has no subname registry deployment block; cannot discover agents.')
  return liveEnsReader(BigInt(deploy.block))
}

export async function createApp(config: Config, deps: AppDeps = {}): Promise<{ app: Express; state: AppState }> {
  const generate = deps.generate === undefined ? await defaultGenerator(config) : deps.generate
  const state = new AppState(config, deps.chain, new Narrator(generate, generate ? config.GEMINI_MODEL : null))
  // The investigator runs once at start so the case list is populated for judging.
  state.runAnalysis()
  const directory = new AgentDirectory(deps.ens ?? (await liveEns(state)))
  const verifier =
    deps.verifier !== undefined
      ? deps.verifier
      : config.NODE_ENV === 'test'
        ? null
        : new ChainVerifier(state.chain, [...state.world.lots.keys()], [...state.world.batches.keys()]).start()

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
  app.use('/api', buildRouter(state, directory, verifier))
  app.use(notFound)
  app.use(errorHandler)
  return { app, state }
}
