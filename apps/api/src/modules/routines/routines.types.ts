import type { Routine, RoutineExercise } from '@fitcircle/shared';

export interface RoutineItem extends Routine {
  userId: string;
}

/** Another routine that must give up weekdays now assigned to the routine being saved. */
export interface ScheduleRelease {
  routineId: string;
  version: number;
  scheduledDays: Routine['scheduledDays'];
}

/** Entry shape saved before per-set targets existed (local development data only). */
interface LegacyEntry {
  targetSets?: number;
  targetReps?: number;
  targetWeightKg?: number;
  targetDurationSec?: number;
}

/** Read a stored item, expanding legacy single-target entries into per-set targets. */
export function fromStoredRoutine(raw: Record<string, unknown>): RoutineItem {
  const item = raw as unknown as RoutineItem;
  return {
    ...item,
    exercises: item.exercises.map((e): RoutineExercise => {
      if (Array.isArray(e.sets)) return e;
      const {
        targetSets = 1,
        targetReps,
        targetWeightKg,
        targetDurationSec,
        ...rest
      } = e as RoutineExercise & LegacyEntry;
      return {
        ...rest,
        sets: Array.from({ length: targetSets }, () => ({
          reps: targetReps,
          weightKg: targetWeightKg,
          durationSec: targetDurationSec,
        })),
      };
    }),
  };
}
