import { PutCommand } from '@aws-sdk/lib-dynamodb';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, seedSystemExercises } from '../../../test/db';

const { app, db, bearer } = integrationApp('exercises');
const custom = {
  name: 'Landmine Press',
  primaryMuscle: 'shoulders',
  secondaryMuscles: ['chest', 'shoulders'],
  equipment: 'barbell',
  trackingType: 'weight_reps',
};

describe('exercises API', () => {
  let mineId: string;

  beforeAll(async () => {
    await seedSystemExercises(db, ['sys_barbell-bench-press', 'sys_plank', 'sys_pull-up']);
  });

  it('lists system exercises sorted by name', async () => {
    const res = await request(app).get('/api/v1/exercises').set(bearer('user-a'));
    expect(res.status).toBe(200);
    expect(res.body.data.map((e: { name: string }) => e.name)).toEqual([
      'Barbell Bench Press',
      'Plank',
      'Pull-up',
    ]);
    expect(res.body.data[0]).toMatchObject({ isCustom: false, trackingType: 'weight_reps' });
    expect(res.body.data[0].ownerId).toBeUndefined();
  });

  it('creates a private custom exercise (primary muscle removed from secondary)', async () => {
    const res = await request(app).post('/api/v1/exercises').set(bearer('user-a')).send(custom);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Landmine Press',
      isCustom: true,
      secondaryMuscles: ['chest'],
    });
    expect(res.body.data.exerciseId).toMatch(/^usr_/);
    mineId = res.body.data.exerciseId;
  });

  it('filters by search text, muscle and owner', async () => {
    const q = async (qs: string) =>
      (await request(app).get(`/api/v1/exercises?${qs}`).set(bearer('user-a'))).body.data.map(
        (e: { name: string }) => e.name,
      );
    expect(await q('q=PRESS')).toEqual(['Barbell Bench Press', 'Landmine Press']);
    expect(await q('muscle=core')).toEqual(['Plank']);
    expect(await q('owner=mine')).toEqual(['Landmine Press']);
    expect(await q('owner=system&q=landmine')).toEqual([]);
    expect(
      (await request(app).get('/api/v1/exercises?muscle=neck').set(bearer('user-a'))).status,
    ).toBe(400);
  });

  it('keeps custom exercises private to their owner', async () => {
    const list = (await request(app).get('/api/v1/exercises').set(bearer('user-b'))).body.data;
    expect(list.some((e: { name: string }) => e.name === 'Landmine Press')).toBe(false);
    expect(
      (await request(app).get(`/api/v1/exercises/${mineId}`).set(bearer('user-b'))).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/v1/exercises/${mineId}`)
          .set(bearer('user-b'))
          .send({ name: 'Hacked' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/v1/exercises/${mineId}`).set(bearer('user-b'))).status,
    ).toBe(404);
  });

  it('updates own exercises but never library ones', async () => {
    const ok = await request(app)
      .patch(`/api/v1/exercises/${mineId}`)
      .set(bearer('user-a'))
      .send({ name: 'Landmine Push Press' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe('Landmine Push Press');
    const sys = await request(app)
      .patch('/api/v1/exercises/sys_plank')
      .set(bearer('user-a'))
      .send({ name: 'Mine now' });
    expect(sys.status).toBe(403);
    expect(
      (await request(app).delete('/api/v1/exercises/sys_plank').set(bearer('user-a'))).status,
    ).toBe(403);
  });

  it('blocks tracking type changes once the exercise has workout history', async () => {
    await db.doc.send(
      new PutCommand({
        TableName: db.tables.ExerciseHistory,
        Item: { userId: 'user-a', historyKey: `${mineId}#2026-12-01T00:00:00.000Z#s1` },
      }),
    );
    const res = await request(app)
      .patch(`/api/v1/exercises/${mineId}`)
      .set(bearer('user-a'))
      .send({ trackingType: 'duration' });
    expect(res.status).toBe(409);
  });

  it('archives instead of deleting: hidden from the library but still readable', async () => {
    expect(
      (await request(app).delete(`/api/v1/exercises/${mineId}`).set(bearer('user-a'))).status,
    ).toBe(204);
    const list = (await request(app).get('/api/v1/exercises?owner=mine').set(bearer('user-a'))).body
      .data;
    expect(list).toEqual([]);
    const one = await request(app).get(`/api/v1/exercises/${mineId}`).set(bearer('user-a'));
    expect(one.body.data.archived).toBe(true);
    expect(
      (await request(app).delete(`/api/v1/exercises/${mineId}`).set(bearer('user-a'))).status,
    ).toBe(204);
  });

  it('validates input', async () => {
    for (const body of [
      { ...custom, name: 'x' },
      { ...custom, trackingType: 'distance' },
      { ...custom, ownerId: 'SYSTEM' },
      { ...custom, secondaryMuscles: ['chest', 'chest'] },
    ]) {
      expect(
        (await request(app).post('/api/v1/exercises').set(bearer('user-a')).send(body)).status,
      ).toBe(400);
    }
    expect(
      (await request(app).get('/api/v1/exercises/not-an-id').set(bearer('user-a'))).status,
    ).toBe(400);
  });
});
