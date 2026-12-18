import type {
  Equipment,
  MuscleGroup,
  RoutineStatus,
  TrackingType,
  Weekday,
} from '../constants/enums';

export interface Exercise {
  exerciseId: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  instructions: string;
  trackingType: TrackingType;
  /** true for the user's private exercises, false for the shared library. */
  isCustom: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoutineExercise {
  entryId: string;
  exerciseId: string;
  /** Snapshot taken when the routine was last saved. */
  exerciseName: string;
  trackingType: TrackingType;
  primaryMuscle: MuscleGroup;
  order: number;
  /** Planned sets in order; each has its own target. */
  sets: RoutineSetTarget[];
  restSec: number;
}

/** Target for one planned set (kg / seconds). */
export interface RoutineSetTarget {
  reps?: number;
  weightKg?: number;
  durationSec?: number;
}

export interface Routine {
  routineId: string;
  name: string;
  description?: string;
  status: RoutineStatus;
  scheduledDays: Weekday[];
  exercises: RoutineExercise[];
  version: number;
  createdAt: string;
  updatedAt: string;
}
