import type { Routine } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import {
  addSet,
  dayOwners,
  isoWeekdayIn,
  moveItem,
  removeSet,
  stateFromRoutine,
  toggleDay,
  toRoutineInput,
  updateSet,
  validateState,
  type EditorEntry,
  type EditorState,
} from './editor';

const routine = {
  routineId: 'R1',
  name: 'Push',
  status: 'active',
  scheduledDays: [1, 4],
  version: 2,
  exercises: [
    {
      entryId: 'E1',
      exerciseId: 'sys_barbell-bench-press',
      exerciseName: 'Bench',
      trackingType: 'weight_reps',
      primaryMuscle: 'chest',
      order: 0,
      sets: [
        { reps: 10, weightKg: 52.163 },
        { reps: 8, weightKg: 61.235 },
      ],
      restSec: 120,
    },
    {
      entryId: 'E2',
      exerciseId: 'sys_plank',
      exerciseName: 'Plank',
      trackingType: 'duration',
      primaryMuscle: 'core',
      order: 1,
      sets: [{ durationSec: 45 }, { durationSec: 30 }],
      restSec: 60,
    },
  ],
} as Routine;

describe('routine editor helpers', () => {
  it('moves items and ignores out-of-range moves', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('toggles weekdays keeping them sorted', () => {
    expect(toggleDay([1, 5], 3)).toEqual([1, 3, 5]);
    expect(toggleDay([1, 3], 3)).toEqual([1]);
  });

  it('reports which other routine holds each day', () => {
    const owners = dayOwners(
      [routine, { ...routine, routineId: 'R2', name: 'Pull', scheduledDays: [2] }],
      'R1',
    );
    expect([...owners]).toEqual([[2, 'Pull']]);
  });

  it('round-trips per-set targets through the editor in imperial units', () => {
    const state = stateFromRoutine(routine, 'imperial');
    expect(state.exercises[0]!.sets.map((t) => t.weight)).toEqual([115, 135]);
    const input = toRoutineInput(state, 'imperial');
    expect(input.exercises[0]).toEqual({
      entryId: 'E1',
      exerciseId: 'sys_barbell-bench-press',
      restSec: 120,
      sets: [
        { reps: 10, weightKg: 52.163 },
        { reps: 8, weightKg: 61.235 },
      ],
    });
    expect(input.exercises[1]).toEqual({
      entryId: 'E2',
      exerciseId: 'sys_plank',
      restSec: 60,
      sets: [{ durationSec: 45 }, { durationSec: 30 }],
    });
  });

  it('adds a set copying the last one and keeps at least one set', () => {
    const entry = stateFromRoutine(routine, 'metric').exercises[0]!;
    const added = addSet(entry);
    expect(added.sets).toHaveLength(3);
    expect(added.sets[2]).toMatchObject({ reps: 8, weight: 61.2 });
    expect(new Set(added.sets.map((t) => t.key)).size).toBe(3);
    const single = { ...entry, sets: entry.sets.slice(0, 1) };
    expect(removeSet(single, single.sets[0]!.key).sets).toHaveLength(1);
    expect(removeSet(entry, entry.sets[0]!.key).sets.map((t) => t.reps)).toEqual([8]);
    expect(updateSet(entry, entry.sets[1]!.key, { reps: 6 }).sets[1]!.reps).toBe(6);
  });

  it('validates the name and each set, naming the failing set', () => {
    const state: EditorState = { ...stateFromRoutine(routine, 'metric'), name: ' ' };
    const [bench, plank] = state.exercises as [EditorEntry, EditorEntry];
    state.exercises[0] = updateSet(bench, bench.sets[1]!.key, { reps: 0 });
    state.exercises[1] = updateSet(plank, plank.sets[0]!.key, { durationSec: undefined });
    const v = validateState(state);
    expect(v.name).toBeDefined();
    expect(v.entries).toEqual({ E1: 'Set 2: reps must be 1–100', E2: 'Set 1: set a duration' });
  });

  it('computes the ISO weekday in a timezone', () => {
    // 2026-12-20 is a Sunday in UTC; it is already Monday in Auckland.
    const t = new Date('2026-12-20T15:00:00Z');
    expect(isoWeekdayIn('UTC', t)).toBe(7);
    expect(isoWeekdayIn('Pacific/Auckland', t)).toBe(1);
  });
});
