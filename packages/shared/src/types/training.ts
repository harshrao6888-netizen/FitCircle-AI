import type {
  Equipment,
  MuscleGroup,
  RoutineStatus,
  TrackingType,
  Weekday,
  WorkoutStatus,
} from '../constants/enums';
import type { SessionRecord } from './progress';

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

export interface WorkoutSet {
  setId: string;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  completed: boolean;
  target?: { reps?: number; weightKg?: number; durationSec?: number };
}

export interface WorkoutExercise {
  entryId: string;
  exerciseId: string;
  order: number;
  skipped: boolean;
  notes?: string;
  restSec?: number;
  /** Exercise details at the time it was added, so history survives renames and archiving. */
  snapshot: {
    name: string;
    trackingType: TrackingType;
    primaryMuscle: MuscleGroup;
    equipment: Equipment;
  };
  sets: WorkoutSet[];
}

export interface WorkoutSummary {
  totalVolumeKg: number;
  completedSets: number;
  totalReps: number;
  totalDurationSec: number;
  exercisesPerformed: number;
  /** Records set in this workout (compared with earlier workouts only). */
  newPrs?: SessionRecord[];
}

export interface WorkoutSession {
  sessionId: string;
  status: WorkoutStatus;
  routine?: { routineId: string; name: string };
  startedAt: string;
  completedAt?: string;
  discardedAt?: string;
  /** Calendar date the workout started on, in the user's timezone. */
  localDate: string;
  durationSec?: number;
  notes?: string;
  exercises: WorkoutExercise[];
  summary?: WorkoutSummary;
  /** 'pending' between completion and the PR recompute; repaired on the next read. */
  derivedState?: 'pending' | 'ok';
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** Metrics for one exercise in one completed session (see calc/workout.ts). */
export interface ExerciseMetrics {
  topSetWeightKg?: number;
  topSetReps?: number;
  volumeKg?: number;
  totalReps?: number;
  maxReps?: number;
  maxDurationSec?: number;
  totalDurationSec?: number;
}

export interface PreviousPerformance {
  sessionId: string;
  completedAt: string;
  localDate: string;
  sets: { weightKg?: number; reps?: number; durationSec?: number }[];
}

/** An active (or just started) session plus last performance per exercise ID. */
export interface ActiveWorkout {
  session: WorkoutSession;
  previousPerformance: Record<string, PreviousPerformance>;
}
