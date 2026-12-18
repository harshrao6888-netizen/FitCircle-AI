import { z } from 'zod';

const schema = z.object({
  VITE_API_BASE_URL: z.url(),
  VITE_AWS_REGION: z.string().min(1),
  VITE_COGNITO_USER_POOL_ID: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string({ error: 'Required (see infrastructure/cognito.yml outputs)' })
      .regex(/^[a-z]{2}-[a-z]+-\d_[A-Za-z0-9]+$/),
  ),
  VITE_COGNITO_CLIENT_ID: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string({ error: 'Required (see infrastructure/cognito.yml outputs)' }).min(1),
  ),
});

export type WebEnv = z.infer<typeof schema>;

export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid frontend environment (check apps/web/.env): ${issues.join('; ')}`);
  }
}

export function parseEnv(source: Record<string, unknown>): WebEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvError(result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  }
  return result.data;
}

let cached: WebEnv | undefined;
/** Validated env; throws EnvError if misconfigured (main.tsx renders a setup screen). */
export function getEnv(): WebEnv {
  cached ??= parseEnv(import.meta.env);
  return cached;
}
