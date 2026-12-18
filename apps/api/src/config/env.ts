import { existsSync } from 'node:fs';
import { z } from 'zod';

/** Treat empty strings from .env files (e.g. `COGNITO_CLIENT_ID=`) as "not set". */
const optionalString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().optional(),
);

const originList = z
  .string()
  .transform((s) =>
    s
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_VERSION: z.string().default('0.1.0'),

    AWS_REGION: z.string().min(1),
    DYNAMODB_ENDPOINT: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.url().optional(),
    ),
    DYNAMODB_TABLE_PREFIX: z
      .string()
      .regex(/^[a-z0-9-]{3,40}$/, 'Use lowercase letters, digits and hyphens'),

    COGNITO_USER_POOL_ID: optionalString,
    COGNITO_CLIENT_ID: optionalString,

    AI_PROVIDER: z.enum(['openai', 'mock']).default('mock'),
    OPENAI_API_KEY: optionalString,
    OPENAI_MODEL: optionalString,
    AI_DAILY_MESSAGE_LIMIT: z.coerce.number().int().min(1).max(1000).default(20),
    AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(50).max(4000).default(800),

    FRONTEND_URL: originList,
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  .superRefine((env, ctx) => {
    // Every protected endpoint verifies Cognito tokens, so the pool is required in all environments.
    if (!env.COGNITO_USER_POOL_ID)
      ctx.addIssue({
        code: 'custom',
        path: ['COGNITO_USER_POOL_ID'],
        message: 'Required (create the dev pool from infrastructure/cognito.yml)',
      });
    else if (!/^[a-z]{2}-[a-z]+-\d_[A-Za-z0-9]+$/.test(env.COGNITO_USER_POOL_ID))
      ctx.addIssue({
        code: 'custom',
        path: ['COGNITO_USER_POOL_ID'],
        message: 'Expected a user pool ID like ap-south-1_AbC123',
      });
    if (!env.COGNITO_CLIENT_ID)
      ctx.addIssue({ code: 'custom', path: ['COGNITO_CLIENT_ID'], message: 'Required' });
    if (env.NODE_ENV === 'production') {
      if (env.DYNAMODB_ENDPOINT)
        ctx.addIssue({
          code: 'custom',
          path: ['DYNAMODB_ENDPOINT'],
          message: 'Must not be set in production',
        });
      if (env.AI_PROVIDER === 'mock')
        ctx.addIssue({
          code: 'custom',
          path: ['AI_PROVIDER'],
          message: 'Mock AI provider is not allowed in production',
        });
    }
  });

export type Env = z.infer<typeof envSchema>;

export interface Config {
  env: Env['NODE_ENV'];
  isProduction: boolean;
  port: number;
  logLevel: Env['LOG_LEVEL'];
  version: string;
  trustProxy: number;
  corsOrigins: string[];
  aws: { region: string; dynamodbEndpoint?: string; tablePrefix: string };
  cognito: { userPoolId: string; clientId: string };
  ai: {
    provider: Env['AI_PROVIDER'];
    openaiApiKey?: string;
    openaiModel?: string;
    dailyMessageLimit: number;
    maxOutputTokens: number;
  };
}

export class ConfigError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'ConfigError';
  }
}

/** Parse and validate environment variables. Throws ConfigError (never logs secret values). */
export function loadConfig(source: Record<string, string | undefined> = process.env): Config {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  const e = parsed.data;
  return {
    env: e.NODE_ENV,
    isProduction: e.NODE_ENV === 'production',
    port: e.PORT,
    logLevel: e.LOG_LEVEL,
    version: e.APP_VERSION,
    trustProxy: e.TRUST_PROXY,
    corsOrigins: e.FRONTEND_URL,
    aws: {
      region: e.AWS_REGION,
      dynamodbEndpoint: e.DYNAMODB_ENDPOINT,
      tablePrefix: e.DYNAMODB_TABLE_PREFIX,
    },
    cognito: { userPoolId: e.COGNITO_USER_POOL_ID!, clientId: e.COGNITO_CLIENT_ID! },
    ai: {
      provider: e.AI_PROVIDER,
      openaiApiKey: e.OPENAI_API_KEY,
      openaiModel: e.OPENAI_MODEL,
      dailyMessageLimit: e.AI_DAILY_MESSAGE_LIMIT,
      maxOutputTokens: e.AI_MAX_OUTPUT_TOKENS,
    },
  };
}

/** Load a local .env file if present (development only; production injects real env vars). */
export function loadDotEnv(path = '.env'): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
