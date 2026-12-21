import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { seedExerciseSchema, SYSTEM_OWNER_ID } from '@fitcircle/shared';
import { z } from 'zod';
import { createDatabase } from '../client';
import seedData from '../seed/exercises.json' with { type: 'json' };
import { scriptConfig } from './common';

/** Upserts predefined exercises (ownerId = SYSTEM) from seed/exercises.json. Idempotent. */
const config = scriptConfig(process.argv.slice(2), process.env, { productionSafe: true });
const db = createDatabase(config.aws);

const exercises = z.array(seedExerciseSchema).parse(seedData);
const now = new Date().toISOString();

for (let i = 0; i < exercises.length; i += 25) {
  const chunk = exercises.slice(i, i + 25);
  let requests = chunk.map((e) => ({
    PutRequest: {
      Item: {
        ...e,
        ownerId: SYSTEM_OWNER_ID,
        nameLower: e.name.toLowerCase(),
        createdAt: now,
        updatedAt: now,
      },
    },
  }));
  while (requests.length) {
    const res = await db.doc.send(
      new BatchWriteCommand({ RequestItems: { [db.tables.Exercises]: requests } }),
    );
    requests = (res.UnprocessedItems?.[db.tables.Exercises] ?? []) as typeof requests;
  }
}
console.log(`Seeded ${exercises.length} system exercise(s) into ${db.tables.Exercises}.`);
