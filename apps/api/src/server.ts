import { createApp } from './app';
import { cognitoIdentityProvider } from './auth/identityProvider';
import {
  cognitoRegion,
  cognitoTokenVerifier,
  createRawCognitoVerifier,
} from './auth/tokenVerifier';
import { ConfigError, loadConfig, loadDotEnv } from './config/env';
import { createLogger } from './config/logger';
import { createDatabase } from './database/client';

loadDotEnv();

let config;
try {
  config = loadConfig();
} catch (err) {
  if (err instanceof ConfigError) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
  throw err;
}

const logger = createLogger(config);
const db = createDatabase(config.aws);
const rawVerifier = createRawCognitoVerifier(config.cognito);
// Warm the JWKS cache so the first request isn't slowed down; failures are retried on demand.
rawVerifier
  .hydrate()
  .catch((err: unknown) => logger.warn({ err }, 'Could not prefetch Cognito JWKS'));
const app = createApp({
  config,
  logger,
  db,
  verifier: cognitoTokenVerifier(rawVerifier),
  identity: cognitoIdentityProvider(cognitoRegion(config.cognito.userPoolId)),
});

if (config.ai.provider === 'openai' && (!config.ai.openaiApiKey || !config.ai.openaiModel)) {
  logger.warn(
    'AI_PROVIDER=openai but OPENAI_API_KEY or OPENAI_MODEL is missing; the AI coach will be unavailable',
  );
}

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.env }, 'FitCircle API listening');
});

function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    db.client.destroy();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
