/**
 * Security suite (docs/SECURITY.md §4): one place that sweeps every owned resource and every
 * write route. Token rejection, CORS, AI limits and completion idempotency have focused tests
 * elsewhere (see the table in SECURITY.md §4).
 */
import request from 'supertest';
import { ulid } from 'ulid';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING, seedSystemExercises } from '../test/db';
import { localDateIn } from '../utils/time';

const { app, db, bearer } = integrationApp('security');
const api = '/api/v1';
const A = 'user-a';
const B = 'user-b';
const BENCH = 'sys_barbell-bench-press';
const today = localDateIn(ONBOARDING.timezone);

const as = (user: string) => ({
  get: (path: string) => request(app).get(`${api}${path}`).set(bearer(user)),
  post: (path: string, body: object = {}) =>
    request(app).post(`${api}${path}`).set(bearer(user)).send(body),
  patch: (path: string, body: object) =>
    request(app).patch(`${api}${path}`).set(bearer(user)).send(body),
  delete: (path: string) => request(app).delete(`${api}${path}`).set(bearer(user)),
});

const benchSets = () => [
  {
    entryId: ulid(),
    exerciseId: BENCH,
    skipped: false,
    sets: [{ setId: ulid(), weightKg: 60, reps: 8, completed: true }],
  },
];

/** IDs of user A's resources, created once. */
const ids = {
  exercise: '',
  routine: '',
  completed: '',
  active: '',
  activeVersion: 0,
  goal: '',
  conversation: '',
};

describe('security: cross-user access and input hardening', () => {
  beforeAll(async () => {
    await seedSystemExercises(db, [BENCH]);
    for (const u of [A, B]) expect((await as(u).patch('/profile', ONBOARDING)).status).toBe(201);
    const a = as(A);

    ids.exercise = (
      await a.post('/exercises', {
        name: 'Landmine Press',
        primaryMuscle: 'shoulders',
        equipment: 'barbell',
        trackingType: 'weight_reps',
      })
    ).body.data.exerciseId;
    ids.routine = (
      await a.post('/routines', {
        name: 'Push',
        exercises: [{ exerciseId: BENCH, sets: [{ reps: 8, weightKg: 60 }] }],
      })
    ).body.data.routineId;

    // One completed workout, then one left in progress.
    const done = (await a.post('/workouts')).body.data.session.sessionId;
    await a.patch(`/workouts/${done}`, { expectedVersion: 1, exercises: benchSets() }).expect(200);
    await a.post(`/workouts/${done}/complete`).expect(200);
    ids.completed = done;
    const active = (await a.post('/workouts', { routineId: ids.routine })).body.data.session;
    ids.active = active.sessionId;
    ids.activeVersion = active.version;

    await a.post('/progress', { date: today, weightKg: 62 }).expect(201);
    ids.goal = (await a.get('/profile')).body.data.currentGoalId;
    ids.conversation = (await a.post('/ai/conversations')).body.data.conversationId;
    await a.post('/ai/conversations');
  });

  it("returns 404 for every attempt to read or change another user's resources", async () => {
    const b = as(B);
    const attempts = [
      ['GET exercise', b.get(`/exercises/${ids.exercise}`)],
      ['PATCH exercise', b.patch(`/exercises/${ids.exercise}`, { name: 'Mine now' })],
      ['DELETE exercise', b.delete(`/exercises/${ids.exercise}`)],
      ['GET exercise history', b.get(`/exercises/${ids.exercise}/history`)],
      ['GET routine', b.get(`/routines/${ids.routine}`)],
      ['PATCH routine', b.patch(`/routines/${ids.routine}`, { expectedVersion: 1, name: 'x' })],
      ['DELETE routine', b.delete(`/routines/${ids.routine}`)],
      ['POST duplicate routine', b.post(`/routines/${ids.routine}/duplicate`)],
      ['POST start from routine', b.post('/workouts', { routineId: ids.routine })],
      ['GET completed workout', b.get(`/workouts/${ids.completed}`)],
      [
        'PATCH completed workout',
        b.patch(`/workouts/${ids.completed}`, { expectedVersion: 2, exercises: benchSets() }),
      ],
      ['DELETE completed workout', b.delete(`/workouts/${ids.completed}`)],
      ['GET active workout', b.get(`/workouts/${ids.active}`)],
      [
        'PATCH active workout',
        b.patch(`/workouts/${ids.active}`, {
          expectedVersion: ids.activeVersion,
          exercises: benchSets(),
        }),
      ],
      ['POST complete', b.post(`/workouts/${ids.active}/complete`)],
      ['POST discard', b.post(`/workouts/${ids.active}/discard`)],
      ['PATCH goal', b.patch(`/goals/${ids.goal}`, { targetWeightKg: 50 })],
      ['PATCH progress', b.patch(`/progress/${today}`, { weightKg: 99 })],
      ['DELETE progress', b.delete(`/progress/${today}`)],
      ['GET conversation', b.get(`/ai/conversations/${ids.conversation}/messages`)],
      ['POST message', b.post(`/ai/conversations/${ids.conversation}/messages`, { content: 'hi' })],
      ['DELETE conversation', b.delete(`/ai/conversations/${ids.conversation}`)],
    ] as const;

    const results = await Promise.all(
      attempts.map(async ([name, req]) => [name, (await req).status] as const),
    );
    // A readable failure: every attempt that did not get a 404.
    expect(results.filter(([, status]) => status !== 404)).toEqual([]);
  });

  it("leaves user A's data untouched and keeps B's lists empty", async () => {
    const a = as(A);
    expect((await a.get(`/exercises/${ids.exercise}`)).body.data.name).toBe('Landmine Press');
    expect((await a.get(`/routines/${ids.routine}`)).body.data).toMatchObject({
      name: 'Push',
      status: 'active',
      version: 1,
    });
    expect((await a.get(`/workouts/${ids.completed}`)).body.data.status).toBe('completed');
    expect((await a.get(`/workouts/${ids.active}`)).body.data).toMatchObject({
      status: 'in_progress',
      version: ids.activeVersion,
    });
    expect((await a.get('/profile')).body.data).toMatchObject({
      targetWeightKg: ONBOARDING.targetWeightKg,
      currentWeightKg: 62,
    });
    const msgs = await a.get(`/ai/conversations/${ids.conversation}/messages`);
    expect(msgs.status).toBe(200);
    expect(msgs.body.data).toEqual([]);

    const b = as(B);
    const lists = await Promise.all([
      b.get('/workouts'),
      b.get('/records'),
      b.get('/progress'),
      b.get('/ai/conversations'),
      b.get('/routines'),
      b.get('/exercises?owner=mine'),
    ]);
    expect(lists.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(lists[0]!.body.data).toEqual([]);
    expect(lists[1]!.body.data.records).toEqual([]);
    expect(lists[2]!.body.data.entries ?? lists[2]!.body.data).toEqual([]);
    expect(lists[3]!.body.data).toEqual([]);
    expect(lists[4]!.body.data).toEqual([]);
    expect(lists[5]!.body.data).toEqual([]);
    expect((await b.get('/workouts/active')).body.data).toBeNull();
  });

  it('rejects a userId (or any unknown field) in every create and update body', async () => {
    const b = as(B);
    const inject = { userId: A };
    const attempts = [
      ['PATCH profile', b.patch('/profile', { name: 'B', ...inject })],
      ['POST goal', b.post('/goals', { goalType: 'general_fitness', ...inject })],
      [
        'POST exercise',
        b.post('/exercises', {
          name: 'X',
          primaryMuscle: 'chest',
          equipment: 'barbell',
          trackingType: 'weight_reps',
          ...inject,
        }),
      ],
      ['POST routine', b.post('/routines', { name: 'R', ...inject })],
      ['POST workout', b.post('/workouts', inject)],
      ['POST progress', b.post('/progress', { date: today, weightKg: 70, ...inject })],
      ['POST conversation', b.post('/ai/conversations', inject)],
    ] as const;
    const results = await Promise.all(
      attempts.map(async ([name, req]) => {
        const res = await req;
        return [name, res.status, res.body.error?.code] as const;
      }),
    );
    expect(
      results.filter(([, status, code]) => status !== 400 || code !== 'VALIDATION_ERROR'),
    ).toEqual([]);
    // Nothing was created for B by the rejected requests.
    expect((await b.get('/routines')).body.data).toEqual([]);
    expect((await b.get('/workouts/active')).body.data).toBeNull();
  });

  it("rejects pagination cursors taken from another user's lists", async () => {
    const page = await as(A).get('/ai/conversations?limit=1');
    const cursor = page.body.meta.nextCursor;
    expect(cursor).toBeDefined();
    const stolen = await as(B).get(`/ai/conversations?limit=1&cursor=${cursor}`);
    expect(stolen.status).toBe(400);
  });

  it('answers invalid input with a 400 envelope and no internals', async () => {
    const res = await as(A).post('/progress', { date: 'not-a-date', weightKg: 'heavy' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(res.body.error.requestId).toBeDefined();
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/stack|node_modules|\.ts:\d+|DynamoDB|ValidationException/i);

    const malformed = await request(app)
      .post(`${api}/progress`)
      .set(bearer(A))
      .set('Content-Type', 'application/json')
      .send('{"date": ');
    expect(malformed.status).toBe(400);
    expect(JSON.stringify(malformed.body)).not.toMatch(/stack|node_modules|SyntaxError/i);
  });
});
