import { defineConfig } from 'vitest/config'

// Local config so the backend never picks up the frontend's vite.config.ts.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
