import { isoWeekday } from '@fitcircle/shared';
import request from 'supertest';
import { ulid } from 'ulid';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING, seedSystemExercises } from '../../../test/db';
import { localDateIn } from '../../../utils/time';

const { app, db, bearer } = integrationApp('dashboard');
const api = '/api/v1';
const BENCH = 'sys_barbell-bench-press';
const today = () => localDateIn(ONBOARDING.timezone);

const dashboard = async (user: string) => {
  const res = await request(app).get(`${api}/dashboard`).set(bearer(user));
  expect(res.status).toBe(200);
  return res.body.data;
};

describe('GET /dashboard', () => {
  beforeAll(async () => {
    await seedSystemExercises(db, [BENCH]);
    for (const u of ['user-a', 'user-b'])
      await request(app).patch(`${api}/profile`).set(bearer(u)).send(ONBOARDING);
  });

  it('requires authentication and a profile', async () => {
    expect((await request(app).get(`${api}/dashboard`)).status).toBe(401);
    const none = await request(app).get(`${api}/dashboard`).set(bearer('no-profile'));
    expect(none.status).toBe(404);
  });

  it('gives a new user empty values, never placeholder numbers', async () => {
    const d = await dashboard('user-a');
    expect(d).toMatchObject({
      greetingName: 'Asha',
      today: today(),
      weekday: isoWeekday(today()),
      restDay: true,
      week: { completed: 0, target: 4 },
      // The account is less than 7 days old.
      consistency: { pct: null, completed: 0, target: 16 },
      weight: { startingWeightKg: 62.5, currentWeightKg: 62.5, changeKg: 0, toTargetKg: -2.5 },
      recentPrs: [],
      recentWorkouts: [],
    });
    expect(d.todayRoutine).toBeUndefined();
    expect(d.activeSession).toBeUndefined();
    expect(d.week.days).toHaveLength(7);
    expect(d.week.days.every((x: { workouts: number }) => x.workouts === 0)).toBe(true);
  });

  it("shows today's routine, the active workout, then the completed workout and its PRs", async () => {
    const routine = await request(app)
      .post(`${api}/routines`)
      .set(bearer('user-a'))
      .send({
        name: 'Push',
        scheduledDays: [isoWeekday(today())],
        exercises: [{ exerciseId: BENCH, sets: [{ reps: 8, weightKg: 60 }] }],
      });
    expect(routine.status).toBe(201);
    const routineId = routine.body.data.routineId;

    const started = await request(app)
      .post(`${api}/workouts`)
      .set(bearer('user-a'))
      .send({ routineId });
    expect(started.status).toBe(201);
    const session = started.body.data.session;

    let d = await dashboard('user-a');
    expect(d.restDay).toBe(false);
    expect(d.todayRoutine).toEqual({ routineId, name: 'Push', exerciseCount: 1 });
    expect(d.activeSession).toEqual({
      sessionId: session.sessionId,
      startedAt: session.startedAt,
      routineName: 'Push',
    });

    const exercises = [
      {
        entryId: ulid(),
        exerciseId: BENCH,
        skipped: false,
        sets: [{ setId: ulid(), weightKg: 60, reps: 8, completed: true }],
      },
    ];
    await request(app)
      .patch(`${api}/workouts/${session.sessionId}`)
      .set(bearer('user-a'))
      .send({ expectedVersion: 1, exercises })
      .expect(200);
    await request(app)
      .post(`${api}/workouts/${session.sessionId}/complete`)
      .set(bearer('user-a'))
      .send({})
      .expect(200);

    d = await dashboard('user-a');
    expect(d.activeSession).toBeUndefined();
    expect(d.week.completed).toBe(1);
    expect(d.week.days.find((x: { date: string }) => x.date === today()).workouts).toBe(1);
    expect(d.recentWorkouts).toHaveLength(1);
    expect(d.recentWorkouts[0]).toMatchObject({ sessionId: session.sessionId });
    expect(d.recentPrs.length).toBeGreaterThan(0);
    expect(d.recentPrs.length).toBeLessThanOrEqual(5);
    expect(d.recentPrs[0]).toMatchObject({ exerciseId: BENCH, sessionId: session.sessionId });
  });

  it("never shows another user's data", async () => {
    const d = await dashboard('user-b');
    expect(d.week.completed).toBe(0);
    expect(d.recentWorkouts).toEqual([]);
    expect(d.recentPrs).toEqual([]);
    expect(d.restDay).toBe(true);
    expect(d.activeSession).toBeUndefined();
  });
});
