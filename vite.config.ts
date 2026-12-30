import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// Optional: point at a local Chromium when Google Chrome isn't installed.
const chromiumPath = loadEnv('test', '.', 'PLAYWRIGHT_').PLAYWRIGHT_CHROMIUM_PATH

export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['src/**/*.test.tsx'],
          testTimeout: 30_000,
          // The physics runs in real time, so tests shouldn't compete for the GPU.
          fileParallelism: false,
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            viewport: { width: 1200, height: 750 },
            // Uses the installed Google Chrome, so there is no browser to download.
            provider: playwright({ launchOptions: chromiumPath ? { executablePath: chromiumPath } : { channel: 'chrome' } }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
})
