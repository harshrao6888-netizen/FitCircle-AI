import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { E2E } from '../playwright.config';

/**
 * Fresh E2E tables before every run, so the test account starts with no profile and goes
 * through onboarding. Only the `fitcircle-e2e` tables in DynamoDB Local are reset.
 */
export default function globalSetup() {
  if (!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD)
    throw new Error(
      'Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.e2e (a test user on the dev Cognito pool).',
    );
  const apiDir = fileURLToPath(new URL('../../api', import.meta.url));
  const env = { ...process.env, DYNAMODB_TABLE_PREFIX: E2E.tablePrefix };
  for (const script of [['db:reset', '--', '--yes'], ['db:seed']])
    execFileSync('pnpm', script, { cwd: apiDir, env, stdio: 'inherit' });
}
