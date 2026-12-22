import { QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import request from 'supertest';
import { ulid } from 'ulid';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING, seedSystemExercises } from '../../../test/db';

const { app, db, bearer } = integrationApp('workouts');
const api = '/api/v1';

type Body = Record<string, unknown>;
interface SetT {
  setId: string;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  completed: boolean;
}
interface ExerciseT {
  entryId: string;
  exerciseId: string;
  skipped: boolean;
  restSec?: number;
  sets: SetT[];
}

const onboard = (user: string) =>
  request(app).patch(`${api}/profile`).set(bearer(user)).send(ONBOARDING);
const start = (user: string, body: Body = {}) =>
  request(app).post(`${api}/workouts`).set(bearer(user)).send(body);
const patch = (user: string, id: string, body: Body) =>
  request(app).patch(`${api}/workouts/${id}`).set(bearer(user)).send(body);
const complete = (user: string, id: string, body: Body = {}) =>
  request(app).post(`${api}/workouts/${id}/complete`).set(bearer(user)).send(body);

/** Strip server-only fields so a session can be sent back as a PATCH body. */
const editable = (exercises: (ExerciseT & Body)[]) =>
  exercises.map(({ entryId, exerciseId, skipped, restSec, sets }) => ({
    entryId,
    exerciseId,
    skipped,
    restSec,
    sets,
  }));

async function history(user: string) {
  const res = await db.doc.send(
    new QueryCommand({
      TableName: db.tables.ExerciseHistory,
      KeyConditionExpression: 'userId = :u',
      ExpressionAttributeValues: { ':u': user },
    }),
  );
  return res.Items ?? [];
}

describe('workouts API', () => {
  let routineId: string;

  beforeAll(async () => {
    await seedSystemExercises(db, ['sys_barbell-bench-press', 'sys_plank', 'sys_pull-up']);
    for (const u of ['user-a', 'user-b', 'user-c']) expect((await onboard(u)).status).toBe(201);
    const r = await request(app)
      .post(`${api}/routines`)
      .set(bearer('user-a'))
      .send({
        name: 'Push',
        exercises: [
          {
            exerciseId: 'sys_barbell-bench-press',
            sets: [
              { reps: 12, weightKg: 50 },
              { reps: 10, weightKg: 55 },
              { reps: 8, weightKg: 60 },
            ],
            restSec: 120,
          },
          { exerciseId: 'sys_plank', sets: [{ durationSec: 45 }] },
        ],
      });
    routineId = r.body.data.routineId;
  });

  it('has no active workout initially', async () => {
    const res = await request(app).get(`${api}/workouts/active`).set(bearer('user-a'));
    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });

  it('starts from a routine with targets pre-filled and enforces one active session', async () => {
    const res = await start('user-a', { routineId });
    expect(res.status).toBe(201);
    const { session, previousPerformance } = res.body.data;
    expect(session).toMatchObject({
      status: 'in_progress',
      routine: { routineId, name: 'Push' },
      version: 1,
    });
    expect(session.localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(session.exercises[0].snapshot).toEqual({
      name: 'Barbell Bench Press',
      trackingType: 'weight_reps',
      primaryMuscle: 'chest',
      equipment: 'barbell',
    });
    expect(session.exercises[0].sets[2]).toMatchObject({
      weightKg: 60,
      reps: 8,
      completed: false,
      target: { weightKg: 60, reps: 8 },
    });
    expect(previousPerformance).toEqual({});
    expect(session).not.toHaveProperty('userId');

    const again = await start('user-a');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ACTIVE_WORKOUT_EXISTS');
    expect(again.body.error.details[0]).toEqual({
      path: 'activeSessionId',
      message: session.sessionId,
    });

    const active = await request(app).get(`${api}/workouts/active`).set(bearer('user-a'));
    expect(active.body.data.session.sessionId).toBe(session.sessionId);
  });

  it('autosaves with optimistic versioning and resolves snapshots on the server', async () => {
    const { session } = (await request(app).get(`${api}/workouts/active`).set(bearer('user-a')))
      .body.data;
    const exercises = editable(session.exercises);
    exercises[0]!.sets = exercises[0]!.sets.map((s: SetT) => ({ ...s, completed: true }));
    exercises.push({
      entryId: ulid(),
      exerciseId: 'sys_pull-up',
      skipped: false,
      restSec: 90,
      sets: [{ setId: ulid(), reps: 8, completed: true }],
    });

    const ok = await patch('user-a', session.sessionId, {
      expectedVersion: 1,
      exercises,
      notes: 'Felt strong',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.version).toBe(2);
    expect(ok.body.data.exercises[2].snapshot.name).toBe('Pull-up');
    expect(ok.body.data.notes).toBe('Felt strong');

    const stale = await patch('user-a', session.sessionId, { expectedVersion: 1, exercises });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
  });

  it('rejects set fields that do not fit the tracking type and duplicate IDs', async () => {
    const { session } = (await request(app).get(`${api}/workouts/active`).set(bearer('user-a')))
      .body.data;
    const exercises = editable(session.exercises);
    exercises[1]!.sets[0] = { ...exercises[1]!.sets[0]!, reps: 10 };
    exercises[2]!.sets.push({ ...exercises[2]!.sets[0]! });
    const res = await patch('user-a', session.sessionId, {
      expectedVersion: session.version,
      exercises,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'exercises.1.sets.0.reps',
      'exercises.2.sets.1.setId',
    ]);
  });

  it('does not let another user read or change the session', async () => {
    const { session } = (await request(app).get(`${api}/workouts/active`).set(bearer('user-a')))
      .body.data;
    expect(
      (await request(app).get(`${api}/workouts/${session.sessionId}`).set(bearer('user-b'))).status,
    ).toBe(404);
    expect(
      (
        await patch('user-b', session.sessionId, {
          expectedVersion: session.version,
          exercises: [],
        })
      ).status,
    ).toBe(404);
    expect((await complete('user-b', session.sessionId)).status).toBe(404);
    expect(
      (
        await request(app)
          .post(`${api}/workouts/${session.sessionId}/discard`)
          .set(bearer('user-b'))
      ).status,
    ).toBe(404);
  });

  it('completes idempotently, writes history and frees the active slot', async () => {
    const { session } = (await request(app).get(`${api}/workouts/active`).set(bearer('user-a')))
      .body.data;
    expect(
      (await complete('user-a', session.sessionId, { expectedVersion: 1 })).body.error.code,
    ).toBe('VERSION_CONFLICT');

    const res = await complete('user-a', session.sessionId, { expectedVersion: session.version });
    expect(res.status).toBe(200);
    const done = res.body.data;
    expect(done).toMatchObject({ status: 'completed', version: session.version + 1 });
    expect(done.summary).toEqual({
      totalVolumeKg: 1630,
      completedSets: 4,
      totalReps: 38,
      totalDurationSec: 0,
      exercisesPerformed: 2,
      newPrs: [],
    });
    expect(done.derivedState).toBe('ok');
    expect(done.completedAt).toBeDefined();
    expect(done.durationSec).toBeGreaterThanOrEqual(0);

    const retry = await complete('user-a', session.sessionId, { expectedVersion: session.version });
    expect(retry.status).toBe(200);
    expect(retry.body.data).toEqual(done);

    const items = await history('user-a');
    expect(items.map((h) => h.exerciseId).sort()).toEqual([
      'sys_barbell-bench-press',
      'sys_pull-up',
    ]);
    const bench = items.find((h) => h.exerciseId === 'sys_barbell-bench-press')!;
    expect(bench.metrics).toEqual({
      volumeKg: 1630,
      topSetWeightKg: 60,
      topSetReps: 8,
      totalReps: 30,
      maxReps: 12,
    });

    expect(
      (await request(app).get(`${api}/workouts/active`).set(bearer('user-a'))).body.data,
    ).toBeNull();
    expect(
      (await patch('user-a', session.sessionId, { expectedVersion: 1, exercises: [] })).status,
    ).toBe(409);
  });

  it('returns previous performance when the next workout starts', async () => {
    const res = await start('user-a', { routineId });
    expect(res.status).toBe(201);
    const prev = res.body.data.previousPerformance['sys_barbell-bench-press'];
    expect(prev.sets).toEqual([
      { weightKg: 50, reps: 12 },
      { weightKg: 55, reps: 10 },
      { weightKg: 60, reps: 8 },
    ]);
    expect(res.body.data.previousPerformance['sys_plank']).toBeUndefined();
  });

  it('refuses to finish with no completed sets, then discards', async () => {
    const { session } = (await request(app).get(`${api}/workouts/active`).set(bearer('user-a')))
      .body.data;
    const res = await complete('user-a', session.sessionId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');

    const discard = () =>
      request(app).post(`${api}/workouts/${session.sessionId}/discard`).set(bearer('user-a'));
    expect((await discard()).status).toBe(204);
    expect((await discard()).status).toBe(204);
    expect(
      (await request(app).get(`${api}/workouts/active`).set(bearer('user-a'))).body.data,
    ).toBeNull();
    expect((await complete('user-a', session.sessionId)).status).toBe(409);
  });

  it('edits a completed workout, replacing its history', async () => {
    const started = (await start('user-c')).body.data.session;
    const bench = {
      entryId: ulid(),
      exerciseId: 'sys_barbell-bench-press',
      skipped: false,
      sets: [{ setId: ulid(), weightKg: 40, reps: 10, completed: true }],
    };
    const plank = {
      entryId: ulid(),
      exerciseId: 'sys_plank',
      skipped: false,
      sets: [{ setId: ulid(), durationSec: 60, completed: true }],
    };
    const saved = await patch('user-c', started.sessionId, {
      expectedVersion: 1,
      exercises: [bench, plank],
    });
    const done = (await complete('user-c', started.sessionId)).body.data;
    expect(done.summary.totalDurationSec).toBe(60);
    expect((await history('user-c')).length).toBe(2);

    const edited = await patch('user-c', started.sessionId, {
      expectedVersion: done.version,
      exercises: [{ ...bench, sets: [{ ...bench.sets[0], weightKg: 45 }] }],
    });
    expect(edited.status).toBe(200);
    expect(saved.body.data.version).toBe(2);
    expect(edited.body.data.summary.totalVolumeKg).toBe(450);
    const items = await history('user-c');
    expect(items.map((h) => h.exerciseId)).toEqual(['sys_barbell-bench-press']);
    expect(items[0]!.metrics.volumeKg).toBe(450);

    const empty = await patch('user-c', started.sessionId, {
      expectedVersion: edited.body.data.version,
      exercises: [{ ...bench, sets: [{ ...bench.sets[0], completed: false }] }],
    });
    expect(empty.status).toBe(409);
  });

  it('deletes finished workouts with their history, but not one in progress', async () => {
    const list = await db.doc.send(
      new QueryCommand({
        TableName: db.tables.WorkoutSessions,
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': 'user-c' },
      }),
    );
    const id = list.Items![0]!.sessionId as string;
    expect((await request(app).delete(`${api}/workouts/${id}`).set(bearer('user-b'))).status).toBe(
      404,
    );
    expect((await request(app).delete(`${api}/workouts/${id}`).set(bearer('user-c'))).status).toBe(
      204,
    );
    expect(await history('user-c')).toEqual([]);
    expect((await request(app).get(`${api}/workouts/${id}`).set(bearer('user-c'))).status).toBe(
      404,
    );

    const active = (await start('user-c')).body.data.session;
    expect(
      (await request(app).delete(`${api}/workouts/${active.sessionId}`).set(bearer('user-c')))
        .status,
    ).toBe(409);
  });

  it('requires onboarding before starting', async () => {
    const res = await start('user-new');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });
});

describe('workouts API: logging an already-completed workout', () => {
  const TZ = 'Asia/Kolkata';
  const MIN = 60_000;
  const localDate = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  /** Start of today in Asia/Kolkata (UTC+05:30, no DST). */
  const localMidnight = () => {
    const now = new Date();
    return Date.parse(`${localDate(now)}T00:00:00+05:30`);
  };
  /** Two ISO times today, `startAgo`/`endAgo` minutes before now, never before local midnight. */
  const todayTimes = (startAgo: number, endAgo: number) => {
    const now = Date.now();
    const floor = localMidnight() + 1000;
    const end = Math.max(floor + MIN, now - endAgo * MIN);
    const start = Math.max(floor, Math.min(end - MIN, now - startAgo * MIN));
    return { startedAt: new Date(start).toISOString(), completedAt: new Date(end).toISOString() };
  };

  /** Starts a blank workout for `user` with one done set and returns the session. */
  async function loggedSession(user: string) {
    const started = (await start(user)).body.data.session;
    const saved = await patch(user, started.sessionId, {
      expectedVersion: started.version,
      exercises: [
        {
          entryId: ulid(),
          exerciseId: 'sys_pull-up',
          skipped: false,
          sets: [{ setId: ulid(), reps: 10, completed: true }],
        },
      ],
    });
    expect(saved.status).toBe(200);
    return saved.body.data;
  }

  beforeAll(async () => {
    await seedSystemExercises(db, ['sys_pull-up']);
    for (const u of ['user-t1', 'user-t2', 'user-t3']) expect((await onboard(u)).status).toBe(201);
  });

  it('completes with given start and finish times', async () => {
    const session = await loggedSession('user-t1');
    const times = todayTimes(90, 30);
    const res = await complete('user-t1', session.sessionId, {
      expectedVersion: session.version,
      ...times,
    });
    expect(res.status).toBe(200);
    const done = res.body.data;
    expect(done.status).toBe('completed');
    expect(done.startedAt).toBe(times.startedAt);
    expect(done.completedAt).toBe(times.completedAt);
    expect(done.durationSec).toBe(
      (Date.parse(times.completedAt) - Date.parse(times.startedAt)) / 1000,
    );
    expect(done.localDate).toBe(localDate(new Date()));
  });

  it('retry with times on a completed workout returns it unchanged', async () => {
    const list = await request(app).get(`${api}/workouts`).set(bearer('user-t1'));
    const first = list.body.data[0];
    const retry = await complete('user-t1', first.sessionId, todayTimes(20, 10));
    expect(retry.status).toBe(200);
    expect(retry.body.data.completedAt).toBe(first.completedAt);
    expect(retry.body.data.startedAt).toBe(first.startedAt);
  });

  it('rejects start not before finish', async () => {
    const session = await loggedSession('user-t2');
    const { completedAt } = todayTimes(60, 5);
    const res = await complete('user-t2', session.sessionId, {
      startedAt: completedAt,
      completedAt,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a finish time in the future', async () => {
    const active = (await request(app).get(`${api}/workouts/active`).set(bearer('user-t2'))).body
      .data.session;
    const res = await complete('user-t2', active.sessionId, {
      startedAt: new Date(Date.now() - 30 * MIN).toISOString(),
      completedAt: new Date(Date.now() + 10 * MIN).toISOString(),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a time on another day', async () => {
    const active = (await request(app).get(`${api}/workouts/active`).set(bearer('user-t2'))).body
      .data.session;
    const { completedAt } = todayTimes(60, 5);
    const res = await complete('user-t2', active.sessionId, {
      startedAt: new Date(localMidnight() - 60 * MIN).toISOString(),
      completedAt,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      (await request(app).get(`${api}/workouts/active`).set(bearer('user-t2'))).body.data,
    ).not.toBeNull();
  });

  it('a session left open from an earlier day counts for today', async () => {
    const session = await loggedSession('user-t3');
    await db.doc.send(
      new UpdateCommand({
        TableName: db.tables.WorkoutSessions,
        Key: { userId: 'user-t3', sessionId: session.sessionId },
        UpdateExpression: 'SET localDate = :d',
        ExpressionAttributeValues: { ':d': '2020-01-01' },
      }),
    );
    const res = await complete('user-t3', session.sessionId, todayTimes(60, 5));
    expect(res.status).toBe(200);
    expect(res.body.data.localDate).toBe(localDate(new Date()));
  });
});
