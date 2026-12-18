import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { SYSTEM_OWNER_ID } from '@fitcircle/shared';
import { createDatabase } from '../client';
import seedData from '../seed/exercises.json' with { type: 'json' };
import { scriptConfig } from './common';

/**
 * Upserts predefined exercises (ownerId = SYSTEM) from seed/exercises.json. Idempotent.
 * The exercise catalogue and its validation schema are added in Phase 3.
 */
const config = scriptConfig();
const db = createDatabase(config.aws);

const exercises = seedData as Record<string, unknown>[];

const now = new Date().toISOString();
for (let i = 0; i < exercises.length; i += 25) {
  const chunk = exercises.slice(i, i + 25);
  await db.doc.send(
    new BatchWriteCommand({
      RequestItems: {
        [db.tables.Exercises]: chunk.map((e) => ({
          PutRequest: { Item: { ...e, ownerId: SYSTEM_OWNER_ID, createdAt: now, updatedAt: now } },
        })),
      },
    }),
  );
}
console.log(`Seeded ${exercises.length} system exercise(s) into ${db.tables.Exercises}.`);
