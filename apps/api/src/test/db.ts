import type { AppDeps } from '../app';
import type { Database } from '../database/client';
import { afterAll, beforeAll } from 'vitest';
import { dropTables, ensureTables } from '../database/schema';
import { testApp } from './helpers';

/** Integration-test app backed by a fresh, uniquely-prefixed set of DynamoDB Local tables. */
export function integrationApp(
  name: string,
  options: { env?: Record<string, string>; deps?: Pick<AppDeps, 'aiProvider'> } = {},
) {
  const prefix = `fitcircle-it-${name}-${Date.now().toString(36)}`;
  const ctx = testApp({ ...options.env, DYNAMODB_TABLE_PREFIX: prefix }, options.deps);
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

/** Write a few real catalogue exercises as SYSTEM exercises. */
export async function seedSystemExercises(db: Database, ids: string[]) {
  const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
  const seed = (await import('../database/seed/exercises.json', { with: { type: 'json' } }))
    .default as {
    exerciseId: string;
    name: string;
  }[];
  for (const id of ids) {
    const e = seed.find((x) => x.exerciseId === id);
    if (!e) throw new Error(`Unknown seed exercise ${id}`);
    await db.doc.send(
      new PutCommand({
        TableName: db.tables.Exercises,
        Item: {
          ...e,
          ownerId: 'SYSTEM',
          nameLower: e.name.toLowerCase(),
          createdAt: 't',
          updatedAt: 't',
        },
      }),
    );
  }
}
