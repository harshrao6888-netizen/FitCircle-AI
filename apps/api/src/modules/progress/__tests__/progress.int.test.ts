import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING } from '../../../test/db';

const { app, bearer } = integrationApp('progress');
const api = '/api/v1';
const profile = async (user: string) =>
  (await request(app).get(`${api}/profile`).set(bearer(user))).body.data;
const log = (user: string, body: Record<string, unknown>) =>
  request(app).post(`${api}/progress`).set(bearer(user)).send(body);

describe('progress API', () => {
  let today: string;

  beforeAll(async () => {
    for (const u of ['user-a', 'user-b'])
      await request(app).patch(`${api}/profile`).set(bearer(u)).send(ONBOARDING);
    today = (await profile('user-a')).currentWeightDate;
  });

  it('logs today’s weight and makes it the current weight', async () => {
    const res = await log('user-a', { date: today, weightKg: 62, waistCm: 70, notes: 'Morning' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      date: today,
      weightKg: 62,
      waistCm: 70,
      notes: 'Morning',
    });
    expect(await profile('user-a')).toMatchObject({ currentWeightKg: 62, startingWeightKg: 62.5 });
  });

  it('rejects duplicates, future dates and out-of-range values', async () => {
    expect((await log('user-a', { date: today, weightKg: 61 })).status).toBe(409);
    const future = await log('user-a', { date: '2999-01-01', weightKg: 61 });
    expect(future.status).toBe(400);
    expect(future.body.error.details[0].path).toBe('date');
    expect((await log('user-a', { date: '2026-01-01', weightKg: 10 })).status).toBe(400);
    expect((await log('user-a', { date: '2026-01-01', weightKg: 60, chestCm: 5 })).status).toBe(
      400,
    );
  });

  it('does not move the current weight for a back-dated entry', async () => {
    expect((await log('user-a', { date: '2026-01-15', weightKg: 64 })).status).toBe(201);
    expect((await profile('user-a')).currentWeightKg).toBe(62);
  });

  it('updates an entry, keeps the current weight in step and clears fields with null', async () => {
    const res = await request(app)
      .patch(`${api}/progress/${today}`)
      .set(bearer('user-a'))
      .send({ weightKg: 61.8, waistCm: null });
    expect(res.status).toBe(200);
    expect(res.body.data.weightKg).toBe(61.8);
    expect(res.body.data).not.toHaveProperty('waistCm');
    expect((await profile('user-a')).currentWeightKg).toBe(61.8);
    expect(
      (
        await request(app)
          .patch(`${api}/progress/2020-01-01`)
          .set(bearer('user-a'))
          .send({ weightKg: 60 })
      ).status,
    ).toBe(404);
  });

  it('lists entries for a period with stats', async () => {
    const all = await request(app).get(`${api}/progress?range=all`).set(bearer('user-a'));
    expect(all.status).toBe(200);
    expect(all.body.data.entries.map((e: { date: string }) => e.date)).toEqual([
      '2026-01-15',
      today,
    ]);
    expect(all.body.data.stats).toMatchObject({
      startingWeightKg: 62.5,
      currentWeightKg: 61.8,
      targetWeightKg: 60,
      changeKg: -0.7,
      changePct: -1.1,
      toTargetKg: -1.8,
      periodChangeKg: -2.2,
    });
    const week = await request(app).get(`${api}/progress?range=1w`).set(bearer('user-a'));
    expect(week.body.data.entries.map((e: { date: string }) => e.date)).toEqual([today]);
    expect(week.body.data.from).toBeDefined();
  });

  it('keeps users apart', async () => {
    const b = await request(app).get(`${api}/progress?range=all`).set(bearer('user-b'));
    expect(b.body.data.entries).toEqual([]);
    expect(
      (await request(app).delete(`${api}/progress/${today}`).set(bearer('user-b'))).status,
    ).toBe(404);
  });

  it('falls back to the newest remaining point when the current entry is deleted', async () => {
    expect(
      (await request(app).delete(`${api}/progress/${today}`).set(bearer('user-a'))).status,
    ).toBe(204);
    // The onboarding weight (today) is newer than the remaining back-dated entry.
    expect(await profile('user-a')).toMatchObject({
      currentWeightKg: 62.5,
      currentWeightDate: today,
    });
    expect(
      (await request(app).delete(`${api}/progress/${today}`).set(bearer('user-a'))).status,
    ).toBe(404);
  });
});
