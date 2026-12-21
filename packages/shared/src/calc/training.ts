import type { MuscleGroup } from '../constants/enums';
import { addDays } from '../dates';
import type { ExerciseMetrics, WorkoutExercise } from '../types/training';
import { performedSets } from './workout';

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface ConsistencyStats {
  weeks: number;
  /** Completed workouts within the window. */
  completed: number;
  /** Planned workouts in the window (weekly frequency × weeks). */
  target: number;
  /** completed ÷ target in percent, rounded (can exceed 100). */
  pct: number;
}

/**
 * Completed workouts vs the weekly target over the last `weeks` × 7 local days, today included.
 * `sessionDates` are the local dates of completed workouts.
 */
export function consistency(
  sessionDates: readonly string[],
  targetPerWeek: number,
  weeks: number,
  today: string,
): ConsistencyStats {
  const from = addDays(today, -(weeks * 7 - 1));
  const completed = sessionDates.filter((d) => d >= from && d <= today).length;
  const target = targetPerWeek * weeks;
  return { weeks, completed, target, pct: target > 0 ? Math.round((completed / target) * 100) : 0 };
}

/** Completed sets per primary muscle group across the given workouts (skipped exercises excluded). */
export function muscleBalance(
  sessions: readonly {
    exercises: readonly Pick<WorkoutExercise, 'skipped' | 'sets' | 'snapshot'>[];
  }[],
): Partial<Record<MuscleGroup, number>> {
  const sets: Partial<Record<MuscleGroup, number>> = {};
  for (const s of sessions)
    for (const e of s.exercises) {
      const n = performedSets(e, e.snapshot.trackingType).length;
      if (n) sets[e.snapshot.primaryMuscle] = (sets[e.snapshot.primaryMuscle] ?? 0) + n;
    }
  return sets;
}

export interface StrengthTrend {
  sessions: number;
  from: string;
  to: string;
  firstTopSetKg?: number;
  lastTopSetKg?: number;
  topSetChangePct?: number;
  firstVolumeKg?: number;
  lastVolumeKg?: number;
  volumeChangePct?: number;
}

const pctChange = (a?: number, b?: number) =>
  a !== undefined && b !== undefined && a > 0 ? round1(((b - a) / a) * 100) : undefined;

/**
 * First vs last performance of one exercise within a window (needs two sessions).
 * Compares the top-set weight and the session volume; undefined values are left out.
 */
export function strengthTrend(
  entries: readonly { completedAt: string; metrics: ExerciseMetrics }[],
): StrengthTrend | undefined {
  if (entries.length < 2) return undefined;
  const sorted = [...entries].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const first = sorted[0]!;
  const last = sorted.at(-1)!;
  const trend: StrengthTrend = {
    sessions: sorted.length,
    from: first.completedAt,
    to: last.completedAt,
    firstTopSetKg: first.metrics.topSetWeightKg,
    lastTopSetKg: last.metrics.topSetWeightKg,
    topSetChangePct: pctChange(first.metrics.topSetWeightKg, last.metrics.topSetWeightKg),
    firstVolumeKg: first.metrics.volumeKg,
    lastVolumeKg: last.metrics.volumeKg,
    volumeChangePct: pctChange(first.metrics.volumeKg, last.metrics.volumeKg),
  };
  for (const k of Object.keys(trend) as (keyof StrengthTrend)[])
    if (trend[k] === undefined) delete trend[k];
  return trend;
}
