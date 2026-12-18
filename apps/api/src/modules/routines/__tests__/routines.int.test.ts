import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, seedSystemExercises } from '../../../test/db';

const { app, db, bearer } = integrationApp('routines');

const sets = <T>(n: number, target: T) => Array.from({ length: n }, () => ({ ...target }));
const bench = {
  exerciseId: 'sys_barbell-bench-press',
  sets: [
    { reps: 12, weightKg: 50 },
    { reps: 10, weightKg: 60 },
    { reps: 8, weightKg: 65 },
  ],
  restSec: 120,
};
const plank = { exerciseId: 'sys_plank', sets: sets(3, { durationSec: 45 }) };
const pullUp = { exerciseId: 'sys_pull-up', sets: sets(4, { reps: 8 }) };

async function create(user: string, body: Record<string, unknown>) {
  return request(app).post('/api/v1/routines').set(bearer(user)).send(body);
}

describe('routines API', () => {
  beforeAll(async () => {
    await seedSystemExercises(db, ['sys_barbell-bench-press', 'sys_plank', 'sys_pull-up']);
  });

  it('creates a routine with exercise snapshots in order', async () => {
    const res = await create('user-a', {
      name: 'Chest day',
      scheduledDays: [3, 1],
      exercises: [bench, plank],
    });
    expect(res.status).toBe(201);
    const r = res.body.data;
    expect(r).toMatchObject({
      name: 'Chest day',
      status: 'active',
      scheduledDays: [1, 3],
      version: 1,
    });
    expect(
      r.exercises.map((e: { exerciseName: string; order: number }) => [e.order, e.exerciseName]),
    ).toEqual([
      [0, 'Barbell Bench Press'],
      [1, 'Plank'],
    ]);
    expect(r.exercises[1]).toMatchObject({ trackingType: 'duration', restSec: 90 });
    expect(r.exercises[0].sets).toEqual(bench.sets);
  });

  it('requires at least one set', async () => {
    const res = await create('user-a', { name: 'Empty', exercises: [{ ...bench, sets: [] }] });
    expect(res.status).toBe(400);
  });

  it('validates targets against each exercise tracking type', async () => {
    const res = await create('user-a', {
      name: 'Bad',
      exercises: [
        { ...bench, sets: [{ reps: 10 }, { weightKg: 60 }] },
        { ...plank, sets: [{ durationSec: 30, reps: 10 }] },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'exercises.0.sets.1.reps',
      'exercises.1.sets.0.reps',
    ]);
  });

  it("rejects unknown exercises and other users' custom exercises", async () => {
    const other = await request(app).post('/api/v1/exercises').set(bearer('user-b')).send({
      name: 'Secret Move',
      primaryMuscle: 'core',
      equipment: 'other',
      trackingType: 'bodyweight_reps',
    });
    const res = await create('user-a', {
      name: 'Sneaky',
      exercises: [
        { exerciseId: other.body.data.exerciseId, sets: sets(3, { reps: 10 }) },
        { ...pullUp, exerciseId: 'sys_nope' },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveLength(2);
  });

  it('moves a weekday from another routine so each day has one routine', async () => {
    const back = await create('user-a', {
      name: 'Back day',
      scheduledDays: [3, 5],
      exercises: [pullUp],
    });
    expect(back.status).toBe(201);
    const list = (await request(app).get('/api/v1/routines').set(bearer('user-a'))).body.data;
    const chest = list.find((r: { name: string }) => r.name === 'Chest day');
    expect(chest.scheduledDays).toEqual([1]);
    expect(chest.version).toBe(2);
    expect(list.find((r: { name: string }) => r.name === 'Back day').scheduledDays).toEqual([3, 5]);
  });

  it('updates with optimistic versioning', async () => {
    const list = (await request(app).get('/api/v1/routines').set(bearer('user-a'))).body.data;
    const chest = list.find((r: { name: string }) => r.name === 'Chest day');
    const reordered = [...chest.exercises].reverse().map((e: Record<string, unknown>) => ({
      entryId: e.entryId,
      exerciseId: e.exerciseId,
      sets: e.sets,
      restSec: e.restSec,
    }));
    const ok = await request(app)
      .patch(`/api/v1/routines/${chest.routineId}`)
      .set(bearer('user-a'))
      .send({ expectedVersion: chest.version, exercises: reordered, description: 'Push focus' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.exercises[0]).toMatchObject({
      exerciseName: 'Plank',
      order: 0,
      entryId: chest.exercises[1].entryId,
    });
    expect(ok.body.data).toMatchObject({ description: 'Push focus', version: chest.version + 1 });

    const stale = await request(app)
      .patch(`/api/v1/routines/${chest.routineId}`)
      .set(bearer('user-a'))
      .send({ expectedVersion: chest.version, name: 'Overwrite' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
  });

  it('duplicates without scheduled days and archives without touching others', async () => {
    const list = (await request(app).get('/api/v1/routines').set(bearer('user-a'))).body.data;
    const back = list.find((r: { name: string }) => r.name === 'Back day');
    const copy = await request(app)
      .post(`/api/v1/routines/${back.routineId}/duplicate`)
      .set(bearer('user-a'))
      .send({});
    expect(copy.status).toBe(201);
    expect(copy.body.data).toMatchObject({ name: 'Back day (copy)', scheduledDays: [] });
    expect(copy.body.data.exercises).toHaveLength(1);

    expect(
      (await request(app).delete(`/api/v1/routines/${back.routineId}`).set(bearer('user-a')))
        .status,
    ).toBe(204);
    const active = (await request(app).get('/api/v1/routines').set(bearer('user-a'))).body.data;
    expect(active.map((r: { name: string }) => r.name).sort()).toEqual([
      'Back day (copy)',
      'Chest day',
    ]);
    const archived = (
      await request(app).get('/api/v1/routines?status=archived').set(bearer('user-a'))
    ).body.data;
    expect(archived[0]).toMatchObject({ name: 'Back day', status: 'archived', scheduledDays: [] });

    const edit = await request(app)
      .patch(`/api/v1/routines/${back.routineId}`)
      .set(bearer('user-a'))
      .send({ expectedVersion: archived[0].version, name: 'Revived' });
    expect(edit.status).toBe(409);
  });

  it('isolates routines between users', async () => {
    const list = (await request(app).get('/api/v1/routines').set(bearer('user-a'))).body.data;
    const id = list[0].routineId;
    expect((await request(app).get(`/api/v1/routines/${id}`).set(bearer('user-b'))).status).toBe(
      404,
    );
    expect((await request(app).delete(`/api/v1/routines/${id}`).set(bearer('user-b'))).status).toBe(
      404,
    );
    expect(
      (
        await request(app)
          .patch(`/api/v1/routines/${id}`)
          .set(bearer('user-b'))
          .send({ expectedVersion: 1, name: 'x' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).post(`/api/v1/routines/${id}/duplicate`).set(bearer('user-b')).send({}))
        .status,
    ).toBe(404);
    expect((await request(app).get('/api/v1/routines').set(bearer('user-b'))).body.data).toEqual(
      [],
    );
  });

  it('blocks tracking type changes for exercises used in an active routine', async () => {
    const ex = await request(app).post('/api/v1/exercises').set(bearer('user-a')).send({
      name: 'Sled Push',
      primaryMuscle: 'legs',
      equipment: 'other',
      trackingType: 'weight_reps',
    });
    await create('user-a', {
      name: 'Conditioning',
      exercises: [{ exerciseId: ex.body.data.exerciseId, sets: sets(3, { reps: 10 }) }],
    });
    const res = await request(app)
      .patch(`/api/v1/exercises/${ex.body.data.exerciseId}`)
      .set(bearer('user-a'))
      .send({ trackingType: 'duration' });
    expect(res.status).toBe(409);
  });

  it('reads routines saved before per-set targets as expanded sets', async () => {
    const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
    const now = new Date().toISOString();
    await db.doc.send(
      new PutCommand({
        TableName: db.tables.WorkoutRoutines,
        Item: {
          userId: 'user-legacy',
          routineId: '01JF0000000000000000000000',
          name: 'Old',
          status: 'active',
          scheduledDays: [],
          exercises: [
            {
              entryId: '01JF0000000000000000000001',
              exerciseId: 'sys_pull-up',
              exerciseName: 'Pull-Up',
              trackingType: 'bodyweight_reps',
              primaryMuscle: 'back',
              order: 0,
              targetSets: 2,
              targetReps: 8,
              restSec: 90,
            },
          ],
          version: 1,
          createdAt: now,
          updatedAt: now,
        },
      }),
    );
    const res = await request(app)
      .get('/api/v1/routines/01JF0000000000000000000000')
      .set(bearer('user-legacy'));
    expect(res.status).toBe(200);
    expect(res.body.data.exercises[0].sets).toEqual([{ reps: 8 }, { reps: 8 }]);
    expect(res.body.data.exercises[0]).not.toHaveProperty('targetSets');
  });
});
