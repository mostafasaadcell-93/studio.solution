import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests in a real browser against the web version of the app and your TEST Supabase project
 * (demo data + test payments on). See e2e/README.md.
 *   npm run e2e            (starts the web app on :8081 if it isn't running)
 *   E2E_BASE_URL=http://localhost:8765 npm run e2e   (use an already-running build)
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:8081';

export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e/report' }]],
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'npx expo start --web --port 8081', url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
