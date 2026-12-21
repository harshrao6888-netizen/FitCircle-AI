import { createApp, type AppDeps } from '../app';
import type { IdentityProvider } from '../auth/identityProvider';
import { loadConfig, type Config } from '../config/env';
import { createLogger } from '../config/logger';
import { createDatabase } from '../database/client';
import { signAccessToken, testVerifier } from './jwt';

export const BASE_ENV = {
  NODE_ENV: 'test',
  AWS_REGION: 'ap-south-1',
  DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
  DYNAMODB_TABLE_PREFIX: 'fitcircle-test',
  COGNITO_USER_POOL_ID: 'ap-south-1_TestPool1',
  COGNITO_CLIENT_ID: 'test-client-id',
  FRONTEND_URL: 'http://localhost:5173',
} as const;

export function testConfig(overrides: Record<string, string | undefined> = {}): Config {
  return loadConfig({ ...BASE_ENV, ...overrides });
}

export interface FakeIdentity extends IdentityProvider {
  deleted: string[];
  failNext?: boolean;
}

export function fakeIdentity(): FakeIdentity {
  const identity: FakeIdentity = {
    deleted: [],
    async deleteSelf(token) {
      if (identity.failNext) {
        identity.failNext = false;
        throw new Error('Cognito unavailable');
      }
      identity.deleted.push(token);
    },
  };
  return identity;
}

export function testApp(
  overrides: Record<string, string | undefined> = {},
  deps: Pick<AppDeps, 'aiProvider'> = {},
) {
  const config = testConfig(overrides);
  const db = createDatabase(config.aws);
  const identity = fakeIdentity();
  const app = createApp({
    config,
    logger: createLogger(config),
    db,
    verifier: testVerifier(config.cognito),
    identity,
    ...deps,
  });
  const tokenFor = (userId: string) => signAccessToken(config.cognito, userId);
  const bearer = (userId: string) => ({ Authorization: `Bearer ${tokenFor(userId)}` });
  return { app, config, db, identity, tokenFor, bearer };
}
