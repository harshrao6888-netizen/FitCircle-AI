import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testApp } from '../../test/helpers';
import { dropTables, ensureTables, listAllTables } from '../schema';

const prefix = `fitcircle-it-${Date.now().toString(36)}`;
const { app, db } = testApp({ DYNAMODB_TABLE_PREFIX: prefix });

describe('DynamoDB Local schema', () => {
  beforeAll(async () => {
    await ensureTables(db.client, prefix);
  });

  afterAll(async () => {
    await dropTables(db.client, prefix);
    db.client.destroy();
  });

  it('creates all 10 tables and is idempotent', async () => {
    const tables = (await listAllTables(db.client)).filter((t) => t.startsWith(`${prefix}-`));
    expect(tables).toHaveLength(10);
    expect(await ensureTables(db.client, prefix)).toEqual([]);
  });

  it('creates the sparse completedAt GSI on WorkoutSessions', async () => {
    const res = await db.client.send(
      new DescribeTableCommand({ TableName: db.tables.WorkoutSessions }),
    );
    expect(res.Table?.GlobalSecondaryIndexes?.map((g) => g.IndexName)).toEqual(['GSI1']);
  });

  it('reports database health on a loopback deep check', async () => {
    const res = await request(app).get('/api/v1/health?deep=1');
    expect(res.status).toBe(200);
    expect(res.body.data.checks).toEqual({ database: 'ok' });
  });
});
