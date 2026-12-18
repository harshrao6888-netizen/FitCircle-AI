import request from 'supertest';
import { ulid } from 'ulid';
import { beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, ONBOARDING, seedSystemExercises } from '../../../test/db';

const { app, db, bearer } = integrationApp('records');
const api = '/api/v1';
const BENCH = 'sys_barbell-bench-press';
const PLANK = 'sys_plank';

/** Start, log the given bench sets (and optionally a plank), complete. Returns the completed session. */
async function workout(user: string, bench: [number, number][], plankSec?: number) {
  const started = (await request(app).post(`${api}/workouts`).set(bearer(user)).send({})).body.data
    .session;
  const exercises = [
    {
      entryId: ulid(),
      exerciseId: BENCH,
      skipped: false,
      sets: bench.map(([weightKg, reps]) => ({ setId: ulid(), weightKg, reps, completed: true })),
    },
    ...(plankSec
      ? [
          {
            entryId: ulid(),
            exerciseId: PLANK,
            skipped: false,
            sets: [{ setId: ulid(), durationSec: plankSec, completed: true }],
          },
        ]
      : []),
  ];
  const saved = await request(app)
    .patch(`${api}/workouts/${started.sessionId}`)
    .set(bearer(user))
    .send({ expectedVersion: 1, exercises });
  expect(saved.status).toBe(200);
  const done = await request(app)
    .post(`${api}/workouts/${started.sessionId}/complete`)
    .set(bearer(user))
    .send({});
  expect(done.status).toBe(200);
  return done.body.data;
}

const records = async (user: string) =>
  (await request(app).get(`${api}/records`).set(bearer(user))).body.data;

describe('records, history and PR recompute', () => {
  beforeAll(async () => {
    await seedSystemExercises(db, [BENCH, PLANK]);
    for (const u of ['user-a', 'user-b'])
      await request(app).patch(`${api}/profile`).set(bearer(u)).send(ONBOARDING);
  });

  const ids: string[] = [];

  it('creates PRs on the first workout without flagging them as new', async () => {
    const w = await workout(
      'user-a',
      [
        [50, 12],
        [55, 10],
        [60, 8],
      ],
      60,
    );
    ids.push(w.sessionId);
    expect(w.derivedState).toBe('ok');
    expect(w.summary.newPrs).toEqual([]);
    const { records: list } = await records('user-a');
    const bench = list.find((r: { exerciseId: string }) => r.exerciseId === BENCH);
    expect(bench).toMatchObject({
      exerciseName: 'Barbell Bench Press',
      heaviestSet: { weightKg: 60, reps: 8, sessionId: w.sessionId },
      bestSessionVolume: { volumeKg: 1630 },
    });
    expect(
      list.find((r: { exerciseId: string }) => r.exerciseId === PLANK).longestSet.durationSec,
    ).toBe(60);
  });

  it('reports new records in the summary of a better workout', async () => {
    const w = await workout('user-a', [[65, 5]], 50);
    ids.push(w.sessionId);
    expect(w.summary.newPrs).toEqual([
      {
        type: 'heaviestSet',
        value: { weightKg: 65, reps: 5 },
        previous: { weightKg: 60, reps: 8 },
        exerciseId: BENCH,
        exerciseName: 'Barbell Bench Press',
        trackingType: 'weight_reps',
      },
    ]);
    const got = await request(app).get(`${api}/workouts/${w.sessionId}`).set(bearer('user-a'));
    expect(got.body.data.summary.newPrs).toHaveLength(1);
    const { recent } = await records('user-a');
    expect(recent[0]).toMatchObject({ type: 'heaviestSet', sessionId: w.sessionId });
  });

  it('recomputes PRs when a completed workout is edited', async () => {
    const w = (await request(app).get(`${api}/workouts/${ids[1]}`).set(bearer('user-a'))).body.data;
    const exercises = w.exercises.map((e: Record<string, unknown> & { sets: object[] }) => ({
      entryId: e.entryId,
      exerciseId: e.exerciseId,
      skipped: e.skipped,
      sets: e.exerciseId === BENCH ? [{ ...e.sets[0], weightKg: 57.5 }] : e.sets,
    }));
    const edited = await request(app)
      .patch(`${api}/workouts/${w.sessionId}`)
      .set(bearer('user-a'))
      .send({ expectedVersion: w.version, exercises });
    expect(edited.status).toBe(200);
    expect(edited.body.data.summary.newPrs).toEqual([]);
    const bench = (await records('user-a')).records.find(
      (r: { exerciseId: string }) => r.exerciseId === BENCH,
    );
    expect(bench.heaviestSet).toMatchObject({ weightKg: 60, sessionId: ids[0] });
  });

  it('recomputes PRs when a workout is deleted, and removes PRs with no history left', async () => {
    expect(
      (await request(app).delete(`${api}/workouts/${ids[0]}`).set(bearer('user-a'))).status,
    ).toBe(204);
    const list = (await records('user-a')).records;
    const bench = list.find((r: { exerciseId: string }) => r.exerciseId === BENCH);
    expect(bench.heaviestSet).toMatchObject({ weightKg: 57.5, sessionId: ids[1] });
    expect(
      list.find((r: { exerciseId: string }) => r.exerciseId === PLANK).longestSet.durationSec,
    ).toBe(50);

    expect(
      (await request(app).delete(`${api}/workouts/${ids[1]}`).set(bearer('user-a'))).status,
    ).toBe(204);
    expect((await records('user-a')).records).toEqual([]);
  });

  it('lists completed workouts newest first with cursor pagination and date filters', async () => {
    const made = [];
    for (let i = 0; i < 3; i++) made.push((await workout('user-a', [[40 + i, 10]])).sessionId);
    const page1 = await request(app).get(`${api}/workouts?limit=2`).set(bearer('user-a'));
    expect(page1.status).toBe(200);
    expect(page1.body.data.map((w: { sessionId: string }) => w.sessionId)).toEqual([
      made[2],
      made[1],
    ]);
    expect(page1.body.data[0]).toMatchObject({
      exerciseNames: ['Barbell Bench Press'],
      summary: { completedSets: 1 },
    });
    const cursor = page1.body.meta.nextCursor;
    expect(cursor).toBeDefined();
    const page2 = await request(app)
      .get(`${api}/workouts?limit=2&cursor=${cursor}`)
      .set(bearer('user-a'));
    expect(page2.body.data.map((w: { sessionId: string }) => w.sessionId)).toEqual([made[0]]);

    const stolen = await request(app).get(`${api}/workouts?cursor=${cursor}`).set(bearer('user-b'));
    expect(stolen.status).toBe(400);
    expect((await request(app).get(`${api}/workouts`).set(bearer('user-b'))).body.data).toEqual([]);

    const none = await request(app)
      .get(`${api}/workouts?from=2020-01-01&to=2020-01-31`)
      .set(bearer('user-a'));
    expect(none.body.data).toEqual([]);
    const bad = await request(app)
      .get(`${api}/workouts?from=2026-02-01&to=2026-01-01`)
      .set(bearer('user-a'));
    expect(bad.status).toBe(400);
  });

  it('serves exercise history with the PR item, only for visible exercises', async () => {
    const res = await request(app)
      .get(`${api}/exercises/${BENCH}/history?limit=2`)
      .set(bearer('user-a'));
    expect(res.status).toBe(200);
    expect(res.body.data.entries).toHaveLength(2);
    expect(res.body.data.entries[0].sets).toEqual([{ weightKg: 42, reps: 10 }]);
    expect(res.body.data.entries[0].metrics).toMatchObject({ volumeKg: 420, topSetWeightKg: 42 });
    expect(res.body.data.record.heaviestSet.weightKg).toBe(42);
    expect(res.body.meta.nextCursor).toBeDefined();

    const other = await request(app).get(`${api}/exercises/${BENCH}/history`).set(bearer('user-b'));
    expect(other.body.data).toEqual({ entries: [], record: null });

    const custom = await request(app).post(`${api}/exercises`).set(bearer('user-a')).send({
      name: 'Secret Lift',
      primaryMuscle: 'back',
      equipment: 'other',
      trackingType: 'weight_reps',
    });
    const hidden = await request(app)
      .get(`${api}/exercises/${custom.body.data.exerciseId}/history`)
      .set(bearer('user-b'));
    expect(hidden.status).toBe(404);
  });
});
