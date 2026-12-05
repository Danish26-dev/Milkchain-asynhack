import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Local config so the backend never picks up the frontend's vite.config.ts.
// The contract test imports the frontend's Zod schemas (read-only); `zod` must resolve to the
// backend's copy because the frontend's node_modules is not installed in CI/dev for the backend.
export default defineConfig({
  resolve: { alias: { zod: fileURLToPath(new URL('./node_modules/zod', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], environment: 'node' },
})
