import { z } from 'zod';

const emptyToUndefined = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());

const schema = z.object({
  VITE_API_BASE_URL: z.url(),
  VITE_AWS_REGION: z.string().min(1),
  // Required from Phase 2 (authentication).
  VITE_COGNITO_USER_POOL_ID: emptyToUndefined,
  VITE_COGNITO_CLIENT_ID: emptyToUndefined,
});

function parseEnv() {
  const result = schema.safeParse(import.meta.env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid frontend environment (check apps/web/.env): ${issues}`);
  }
  return result.data;
}

export const env = parseEnv();
