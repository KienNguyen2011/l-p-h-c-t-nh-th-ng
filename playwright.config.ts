import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
  },
  webServer: process.env.K12_E2E_EXTERNAL_SERVER === '1' ? undefined : {
    command: 'node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174',
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:5174/mock-supabase',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    },
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
