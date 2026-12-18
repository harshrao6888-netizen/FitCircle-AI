import type { TrackingType } from '../constants/enums';
import type {
  ExerciseMetrics,
  WorkoutExercise,
  WorkoutSet,
  WorkoutSummary,
} from '../types/training';
import { setVolumeKg } from './volume';

type LoggedSet = Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationSec' | 'completed'>;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** A set counts only when it is marked complete and has the value its tracking type needs. */
export function isSetDone(set: LoggedSet, trackingType: TrackingType): boolean {
  if (!set.completed) return false;
  return trackingType === 'duration' ? (set.durationSec ?? 0) > 0 : (set.reps ?? 0) > 0;
}

/** Completed sets of an exercise that count towards metrics (none if the exercise was skipped). */
export function performedSets<T extends LoggedSet>(
  exercise: { skipped: boolean; sets: T[] },
  trackingType: TrackingType,
): T[] {
  return exercise.skipped ? [] : exercise.sets.filter((s) => isSetDone(s, trackingType));
}

/**
 * Metrics for one exercise in one session, from its performed sets.
 * Weighted volume and the top set apply to `weight_reps` only; bodyweight reps and
 * durations are separate metrics and never mixed into volume.
 */
export function exerciseMetrics(trackingType: TrackingType, sets: LoggedSet[]): ExerciseMetrics {
  if (!sets.length) return {};
  if (trackingType === 'duration') {
    const durations = sets.map((s) => s.durationSec ?? 0);
    return {
      maxDurationSec: Math.max(...durations),
      totalDurationSec: durations.reduce((a, b) => a + b, 0),
    };
  }
  const reps = sets.map((s) => s.reps ?? 0);
  const metrics: ExerciseMetrics = {
    totalReps: reps.reduce((a, b) => a + b, 0),
    maxReps: Math.max(...reps),
  };
  if (trackingType === 'weight_reps') {
    metrics.volumeKg = setVolumeKg(sets.map((s) => ({ ...s, completed: true })));
    // Heaviest set; ties go to the set with more reps.
    let top: LoggedSet | undefined;
    for (const s of sets) {
      if (s.weightKg === undefined) continue;
      if (
        !top ||
        s.weightKg > top.weightKg! ||
        (s.weightKg === top.weightKg && (s.reps ?? 0) > (top.reps ?? 0))
      )
        top = s;
    }
    if (top) {
      metrics.topSetWeightKg = top.weightKg;
      metrics.topSetReps = top.reps;
    }
  }
  return metrics;
}

/** Session totals from all non-skipped exercises. */
export function workoutSummary(
  exercises: Pick<WorkoutExercise, 'skipped' | 'sets' | 'snapshot'>[],
): WorkoutSummary {
  const summary: WorkoutSummary = {
    totalVolumeKg: 0,
    completedSets: 0,
    totalReps: 0,
    totalDurationSec: 0,
    exercisesPerformed: 0,
  };
  for (const e of exercises) {
    const type = e.snapshot.trackingType;
    const done = performedSets(e, type);
    if (!done.length) continue;
    const m = exerciseMetrics(type, done);
    summary.exercisesPerformed += 1;
    summary.completedSets += done.length;
    summary.totalVolumeKg += m.volumeKg ?? 0;
    summary.totalReps += m.totalReps ?? 0;
    summary.totalDurationSec += m.totalDurationSec ?? 0;
  }
  summary.totalVolumeKg = round3(summary.totalVolumeKg);
  return summary;
}
