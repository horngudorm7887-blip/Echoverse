import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:4190'
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.cloud.ts',
  timeout: 40000,
  use: { baseURL, channel: 'chrome' },
  webServer: {
    command:
      'pnpm exec vite build --outDir .artifacts/cloud --logLevel warn && pnpm exec vite preview --outDir .artifacts/cloud --host 127.0.0.1 --port 4190 --strictPort',
    cwd: '..',
    url: baseURL,
    reuseExistingServer: false,
    env: {
      VITE_BASE_PATH: '/',
      VITE_SUPABASE_URL: 'https://db.invalid',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test_only',
      VITE_WORKER_URL: 'https://worker.invalid',
    },
  },
})
