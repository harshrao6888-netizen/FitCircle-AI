import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end journey against a separate local stack (docs/DEVELOPMENT_PLAN.md §2):
 * API on :4100 with its own `fitcircle-e2e` tables in DynamoDB Local and the mock AI, web on
 * :5174. Your `pnpm dev` data (:4000/:5173, `fitcircle-dev` tables) is never touched.
 * Sign-in uses a dedicated test account on the dev Cognito pool, from `.env.e2e`.
 */
if (existsSync('.env.e2e')) process.loadEnvFile('.env.e2e');

export const E2E = {
  apiPort: 4100,
  webPort: 5174,
  tablePrefix: 'fitcircle-e2e',
};
const apiDir = fileURLToPath(new URL('../api', import.meta.url));
const webUrl = `http://localhost:${E2E.webPort}`;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: webUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // The full journey on a phone, then the same account on desktop (one shared test user).
    { name: 'mobile', testMatch: /journey\.spec\.ts/, use: { ...devices['Pixel 7'] } },
    {
      name: 'desktop',
      testMatch: /returning\.spec\.ts/,
      dependencies: ['mobile'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm exec tsx src/server.ts',
      cwd: apiDir,
      url: `http://localhost:${E2E.apiPort}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(E2E.apiPort),
        DYNAMODB_TABLE_PREFIX: E2E.tablePrefix,
        AI_PROVIDER: 'mock',
        FRONTEND_URL: webUrl,
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `pnpm exec vite --port ${E2E.webPort} --strictPort`,
      url: webUrl,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_BASE_URL: `http://localhost:${E2E.apiPort}/api/v1` },
    },
  ],
});
