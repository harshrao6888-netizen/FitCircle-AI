import type { Exercise, WorkoutSession } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import {
  addExercises,
  addSet,
  formatClock,
  formatSet,
  markFilledSetsDone,
  parseDuration,
  pendingSetCount,
  reconcile,
  removeLastSet,
  toggleSetDone,
  toUpdateBody,
  updateSet,
  type WorkoutDraft,
} from './session';

const session: WorkoutSession = {
  sessionId: 'S1',
  status: 'in_progress',
  startedAt: '2026-12-18T10:00:00.000Z',
  localDate: '2026-12-18',
  version: 3,
  createdAt: 't',
  updatedAt: 't',
  exercises: [
    {
      entryId: 'E1',
      exerciseId: 'sys_barbell-bench-press',
      order: 0,
      skipped: false,
      restSec: 120,
      snapshot: {
        name: 'Bench',
        trackingType: 'weight_reps',
        primaryMuscle: 'chest',
        equipment: 'barbell',
      },
      sets: [
        { setId: 'A', completed: false, target: { reps: 8, weightKg: 60 } },
        { setId: 'B', completed: true, reps: 8, weightKg: 60 },
      ],
    },
    {
      entryId: 'E2',
      exerciseId: 'sys_plank',
      order: 1,
      skipped: false,
      snapshot: {
        name: 'Plank',
        trackingType: 'duration',
        primaryMuscle: 'core',
        equipment: 'bodyweight',
      },
      sets: [{ setId: 'C', completed: false }],
    },
  ],
};

const plank: Exercise = {
  exerciseId: 'sys_plank',
  name: 'Plank',
  primaryMuscle: 'core',
  secondaryMuscles: [],
  equipment: 'bodyweight',
  instructions: '',
  trackingType: 'duration',
  isCustom: false,
  createdAt: 't',
  updatedAt: 't',
};

describe('workout session helpers', () => {
  it('builds a PATCH body without server-owned fields', () => {
    const body = toUpdateBody({ ...session, notes: '  ' });
    expect(body.expectedVersion).toBe(3);
    expect(body.notes).toBeNull();
    expect(body.exercises[0]).toEqual({
      entryId: 'E1',
      exerciseId: 'sys_barbell-bench-press',
      skipped: false,
      restSec: 120,
      sets: session.exercises[0]!.sets,
    });
    expect(body.exercises[1]).not.toHaveProperty('snapshot');
  });

  it('fills empty fields from the target when a set is marked done, and toggles back', () => {
    const done = toggleSetDone(session, 'E1', 'A');
    expect(done.exercises[0]!.sets[0]).toMatchObject({ completed: true, reps: 8, weightKg: 60 });
    const undone = toggleSetDone(done, 'E1', 'A');
    expect(undone.exercises[0]!.sets[0]!.completed).toBe(false);
  });

  it('falls back to last time when there is no target', () => {
    const prev = {
      sessionId: 'P',
      completedAt: 't',
      localDate: '2026-12-11',
      sets: [{ durationSec: 50 }],
    };
    const done = toggleSetDone(session, 'E2', 'C', prev);
    expect(done.exercises[1]!.sets[0]).toMatchObject({ completed: true, durationSec: 50 });
  });

  it('adds a set copying the last one with a new ID, and keeps at least one set', () => {
    const more = addSet(session, 'E1');
    const sets = more.exercises[0]!.sets;
    expect(sets).toHaveLength(3);
    expect(sets[2]).toMatchObject({ completed: false, reps: 8, weightKg: 60 });
    expect(sets[2]!.setId).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(removeLastSet(session, 'E2').exercises[1]!.sets).toHaveLength(1);
  });

  it('clears a field by removing the key', () => {
    const s = updateSet(session, 'E1', 'B', { weightKg: undefined });
    expect(s.exercises[0]!.sets[1]).not.toHaveProperty('weightKg');
  });

  it('adds exercises pre-filled from last time', () => {
    const prev = {
      sys_plank: {
        sessionId: 'P',
        completedAt: 't',
        localDate: '2026-12-11',
        sets: [{ durationSec: 60 }, { durationSec: 45 }],
      },
    };
    const s = addExercises({ ...session, exercises: [] }, [plank], prev);
    expect(s.exercises[0]!.sets.map((x) => x.durationSec)).toEqual([60, 45]);
    expect(s.exercises[0]!.snapshot.trackingType).toBe('duration');
  });

  it('counts sets that will not be recorded', () => {
    expect(pendingSetCount(session)).toBe(2);
    const skipped = {
      ...session,
      exercises: [session.exercises[0]!, { ...session.exercises[1]!, skipped: true }],
    };
    expect(pendingSetCount(skipped)).toBe(1);
  });

  it('formats sets, clocks and parses durations', () => {
    expect(formatSet({ weightKg: 61.235, reps: 8 }, 'weight_reps', 'imperial')).toBe('135 lb × 8');
    expect(formatSet({ reps: 12 }, 'bodyweight_reps', 'metric')).toBe('× 12');
    expect(formatSet({ durationSec: 90 }, 'duration', 'metric')).toBe('1:30');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('45')).toBe(45);
    expect(parseDuration('')).toBeUndefined();
    expect(parseDuration('1:x')).toBeUndefined();
  });
});

describe('reconcile (resume after reload)', () => {
  const draft = (patch: Partial<WorkoutDraft>): WorkoutDraft => ({
    userId: 'u1',
    session: { ...session, notes: 'draft edit' },
    baseVersion: 3,
    dirty: true,
    ...patch,
  });

  it('resends an unsynced draft based on the current server version', () => {
    const r = reconcile(draft({}), session, 'u1');
    expect(r).toMatchObject({ kind: 'draft', session: { notes: 'draft edit', version: 3 } });
  });

  it('uses the server when the draft is synced, for another session or another user', () => {
    expect(reconcile(draft({ dirty: false }), session, 'u1').kind).toBe('server');
    expect(
      reconcile(draft({ session: { ...session, sessionId: 'OLD' } }), session, 'u1').kind,
    ).toBe('server');
    expect(reconcile(draft({}), session, 'someone-else').kind).toBe('server');
  });

  it('reports a conflict when the server moved on since the draft', () => {
    const r = reconcile(draft({ baseVersion: 2 }), session, 'u1');
    expect(r.kind).toBe('conflict');
  });

  it('shows nothing when the server has no active workout', () => {
    expect(reconcile(draft({}), null, 'u1').kind).toBe('none');
  });

  it('falls back to the draft when offline', () => {
    expect(reconcile(draft({}), undefined, 'u1').kind).toBe('draft');
    expect(reconcile(null, undefined, 'u1').kind).toBe('none');
  });
});

describe('markFilledSetsDone', () => {
  it('marks filled sets, leaves empty and skipped ones', () => {
    const s: WorkoutSession = {
      ...session,
      exercises: [
        {
          ...session.exercises[0]!,
          sets: [
            { setId: 'A', completed: false, reps: 8, weightKg: 60 },
            { setId: 'B', completed: false, target: { reps: 8 } },
            { setId: 'B2', completed: false, weightKg: 60 },
          ],
        },
        {
          ...session.exercises[1]!,
          sets: [
            { setId: 'C', completed: false, durationSec: 45 },
            { setId: 'D', completed: false },
          ],
        },
        {
          ...session.exercises[0]!,
          entryId: 'E3',
          skipped: true,
          sets: [{ setId: 'F', completed: false, reps: 5 }],
        },
      ],
    };
    const done = markFilledSetsDone(s).exercises.map((e) => e.sets.map((x) => x.completed));
    expect(done).toEqual([[true, false, false], [true, false], [false]]);
  });
});
