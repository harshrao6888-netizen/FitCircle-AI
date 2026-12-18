import { createRequire } from 'node:module';
import { pino, type Logger } from 'pino';
import type { Config } from './env';

/** Paths never written to logs: credentials, tokens and user free text (AI messages, notes). */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.idToken',
  '*.refreshToken',
  '*.apiKey',
  '*.content',
  '*.notes',
];

/** pino-pretty is a dev dependency; fall back to JSON logs when it is not installed. */
function prettyAvailable(): boolean {
  try {
    createRequire(import.meta.url).resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

export function createLogger(config: Pick<Config, 'logLevel' | 'env'>): Logger {
  return pino({
    level: config.env === 'test' ? 'silent' : config.logLevel,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    base: { service: 'fitcircle-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...(config.env === 'development' && prettyAvailable()
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:HH:MM:ss' },
          },
        }
      : {}),
  });
}
