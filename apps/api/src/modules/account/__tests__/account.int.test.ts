import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING } from '../../../test/db';

const { app, db, bearer, identity } = integrationApp('account');

async function countPartition(table: string, pk: string, value: string) {
  const res = await db.doc.send(
    new QueryCommand({
      TableName: table,
      KeyConditionExpression: '#pk = :v',
      ExpressionAttributeNames: { '#pk': pk },
      ExpressionAttributeValues: { ':v': value },
      Select: 'COUNT',
    }),
  );
  return res.Count ?? 0;
}

async function seedUser(userId: string) {
  await request(app).patch('/api/v1/profile').set(bearer(userId)).send(ONBOARDING);
  await request(app).post('/api/v1/goals').set(bearer(userId)).send({ goalType: 'fat_loss' });
  // Items from later phases, written directly to prove cleanup covers every table.
  const conv = `conv-${userId}`;
  const puts: [string, Record<string, unknown>][] = [
    [db.tables.Exercises, { ownerId: userId, exerciseId: 'usr_1' }],
    [db.tables.WorkoutRoutines, { userId, routineId: 'r1' }],
    [db.tables.WorkoutSessions, { userId, sessionId: 's1' }],
    [db.tables.PersonalRecords, { userId, exerciseId: 'sys_bench' }],
    [db.tables.ProgressLogs, { userId, date: '2026-12-01' }],
    [db.tables.ExerciseHistory, { userId, historyKey: 'sys_bench#2026#s1' }],
    [db.tables.AIConversations, { userId, conversationId: conv }],
    [db.tables.AIMessages, { conversationId: conv, messageId: 'm1', userId }],
    [db.tables.AIMessages, { conversationId: conv, messageId: 'm2', userId }],
  ];
  for (const [TableName, Item] of puts) await db.doc.send(new PutCommand({ TableName, Item }));
}

describe('account deletion', () => {
  it('requires explicit confirmation', async () => {
    const res = await request(app)
      .delete('/api/v1/account')
      .set(bearer('user-a'))
      .send({ confirm: 'yes' });
    expect(res.status).toBe(400);
  });

  it("deletes all of the user's data and identity, leaving other users untouched", async () => {
    await seedUser('user-a');
    await seedUser('user-b');

    const res = await request(app)
      .delete('/api/v1/account')
      .set(bearer('user-a'))
      .send({ confirm: 'DELETE' });
    expect(res.status).toBe(204);
    expect(identity.deleted).toHaveLength(1);
    const sub = JSON.parse(
      Buffer.from(identity.deleted[0]!.split('.')[1]!, 'base64url').toString(),
    ).sub;
    expect(sub).toBe('user-a');

    const t = db.tables;
    for (const [table, pk] of [
      [t.Users, 'userId'],
      [t.FitnessGoals, 'userId'],
      [t.WorkoutRoutines, 'userId'],
      [t.WorkoutSessions, 'userId'],
      [t.PersonalRecords, 'userId'],
      [t.ProgressLogs, 'userId'],
      [t.ExerciseHistory, 'userId'],
      [t.AIConversations, 'userId'],
      [t.Exercises, 'ownerId'],
    ] as const) {
      expect(await countPartition(table, pk, 'user-a'), table).toBe(0);
      expect(await countPartition(table, pk, 'user-b'), table).toBeGreaterThan(0);
    }
    expect(await countPartition(t.AIMessages, 'conversationId', 'conv-user-a')).toBe(0);
    expect(await countPartition(t.AIMessages, 'conversationId', 'conv-user-b')).toBe(2);
  });

  it('can be retried after the identity step fails', async () => {
    await seedUser('user-c');
    identity.failNext = true;
    const first = await request(app)
      .delete('/api/v1/account')
      .set(bearer('user-c'))
      .send({ confirm: 'DELETE' });
    expect(first.status).toBe(500);
    expect(await countPartition(db.tables.Users, 'userId', 'user-c')).toBe(0);
    const retry = await request(app)
      .delete('/api/v1/account')
      .set(bearer('user-c'))
      .send({ confirm: 'DELETE' });
    expect(retry.status).toBe(204);
  });
});
