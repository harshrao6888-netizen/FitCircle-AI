import { afterAll, beforeAll } from 'vitest';
import { dropTables, ensureTables } from '../database/schema';
import { testApp } from './helpers';

/** Integration-test app backed by a fresh, uniquely-prefixed set of DynamoDB Local tables. */
export function integrationApp(name: string) {
  const prefix = `fitcircle-it-${name}-${Date.now().toString(36)}`;
  const ctx = testApp({ DYNAMODB_TABLE_PREFIX: prefix });
  beforeAll(async () => {
    await ensureTables(ctx.db.client, prefix);
  });
  afterAll(async () => {
    await dropTables(ctx.db.client, prefix);
    ctx.db.client.destroy();
  });
  return ctx;
}

export const ONBOARDING = {
  name: 'Asha',
  age: 28,
  heightCm: 165,
  currentWeightKg: 62.5,
  targetWeightKg: 60,
  goalType: 'strength_improvement',
  experienceLevel: 'intermediate',
  workoutFrequency: 4,
  dietaryPreference: 'vegetarian',
  unitSystem: 'metric',
  timezone: 'Asia/Kolkata',
} as const;
