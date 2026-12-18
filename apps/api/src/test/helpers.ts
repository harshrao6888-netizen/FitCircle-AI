import { loadConfig, type Config } from '../config/env';
import { createLogger } from '../config/logger';
import { createDatabase } from '../database/client';
import { createApp } from '../app';

export const BASE_ENV = {
  NODE_ENV: 'test',
  AWS_REGION: 'ap-south-1',
  DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
  DYNAMODB_TABLE_PREFIX: 'fitcircle-test',
  FRONTEND_URL: 'http://localhost:5173',
} as const;

export function testConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig({ ...BASE_ENV, ...overrides });
}

export function testApp(overrides: Record<string, string> = {}) {
  const config = testConfig(overrides);
  const db = createDatabase(config.aws);
  const app = createApp({ config, logger: createLogger(config), db });
  return { app, config, db };
}
