import { z } from 'zod'

/**
 * Environment configuration. Names only are documented in backend/.env.example;
 * secrets are never committed. Development defaults exist so `npm run dev` works,
 * but production refuses to start with them (see assertProductionSafe).
 */
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8787),
  /** Comma-separated list of allowed browser origins. */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  /** Secret used to derive per-package QR tokens (HMAC). Never log or expose. */
  QR_TOKEN_SECRET: z.string().min(16).default('dev-only-qr-secret-change-me'),
  /** Static API keys for privileged roles until SIWE sessions are added. */
  ADMIN_API_KEY: z.string().min(12).default('dev-admin-key-change-me'),
  OFFICER_API_KEY: z.string().min(12).default('dev-officer-key-change-me'),
  PROCESSOR_API_KEY: z.string().min(12).default('dev-processor-key-change-me'),
  /** Public base URL of the consumer app, used in QR links. */
  PUBLIC_APP_URL: z.string().default('http://localhost:5173'),
  /** Optional. Enables Gemini narration of investigations. Deterministic analysis never needs it. */
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
})

export type Config = z.infer<typeof Env>

const DEV_DEFAULTS = ['dev-only-qr-secret-change-me', 'dev-admin-key-change-me', 'dev-officer-key-change-me', 'dev-processor-key-change-me']

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const cfg = Env.parse(env)
  assertProductionSafe(cfg)
  return cfg
}

function assertProductionSafe(cfg: Config) {
  if (cfg.NODE_ENV !== 'production') return
  const used = [cfg.QR_TOKEN_SECRET, cfg.ADMIN_API_KEY, cfg.OFFICER_API_KEY, cfg.PROCESSOR_API_KEY].filter((v) => DEV_DEFAULTS.includes(v))
  if (used.length) throw new Error('Refusing to start in production with development default secrets. Set QR_TOKEN_SECRET and the *_API_KEY variables.')
}
