import { describe, expect, it } from 'vitest';
import type { WorkoutExercise } from '../types/training';
import { exerciseMetrics, isSetDone, performedSets, workoutSummary } from './workout';

const set = (weightKg: number | undefined, reps: number | undefined, completed = true) => ({
  weightKg,
  reps,
  completed,
});

const exercise = (
  trackingType: WorkoutExercise['snapshot']['trackingType'],
  sets: { weightKg?: number; reps?: number; durationSec?: number; completed: boolean }[],
  skipped = false,
) => ({
  skipped,
  snapshot: {
    name: 'x',
    trackingType,
    primaryMuscle: 'chest' as const,
    equipment: 'other' as const,
  },
  sets: sets.map((s, i) => ({ setId: String(i), ...s })),
});

describe('isSetDone', () => {
  it('needs completion and the value for the tracking type', () => {
    expect(isSetDone(set(60, 8), 'weight_reps')).toBe(true);
    expect(isSetDone(set(60, 8, false), 'weight_reps')).toBe(false);
    expect(isSetDone(set(60, 0), 'weight_reps')).toBe(false);
    expect(isSetDone({ completed: true, durationSec: 30 }, 'duration')).toBe(true);
    expect(isSetDone({ completed: true, reps: 10 }, 'duration')).toBe(false);
  });
});

describe('exerciseMetrics', () => {
  it('computes volume, top set and reps for weighted sets (spec example)', () => {
    expect(exerciseMetrics('weight_reps', [set(50, 12), set(55, 10), set(60, 8)])).toEqual({
      volumeKg: 1630,
      topSetWeightKg: 60,
      topSetReps: 8,
      totalReps: 30,
      maxReps: 12,
    });
  });

  it('breaks top-set ties by higher reps', () => {
    const m = exerciseMetrics('weight_reps', [set(60, 5), set(60, 8), set(55, 12)]);
    expect([m.topSetWeightKg, m.topSetReps]).toEqual([60, 8]);
  });

  it('keeps bodyweight reps out of volume', () => {
    expect(exerciseMetrics('bodyweight_reps', [set(10, 8), set(undefined, 12)])).toEqual({
      totalReps: 20,
      maxReps: 12,
    });
  });

  it('reports durations for timed exercises', () => {
    expect(
      exerciseMetrics('duration', [
        { completed: true, durationSec: 60 },
        { completed: true, durationSec: 45 },
      ]),
    ).toEqual({ maxDurationSec: 60, totalDurationSec: 105 });
  });

  it('is empty when nothing was performed', () => {
    expect(exerciseMetrics('weight_reps', [])).toEqual({});
  });
});

describe('workoutSummary', () => {
  it('totals only completed sets of non-skipped exercises', () => {
    const summary = workoutSummary([
      exercise('weight_reps', [set(50, 12), set(55, 10), set(60, 8), set(100, 5, false)]),
      exercise('bodyweight_reps', [set(undefined, 10), set(undefined, 8)]),
      exercise('duration', [{ completed: true, durationSec: 45 }]),
      exercise('weight_reps', [set(200, 1)], true),
      exercise('weight_reps', [set(40, 10, false)]),
    ]);
    expect(summary).toEqual({
      totalVolumeKg: 1630,
      completedSets: 6,
      totalReps: 48,
      totalDurationSec: 45,
      exercisesPerformed: 3,
    });
  });

  it('skipped exercises have no performed sets', () => {
    expect(performedSets(exercise('weight_reps', [set(60, 5)], true), 'weight_reps')).toEqual([]);
  });
});
