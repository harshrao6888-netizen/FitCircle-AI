import type { ExerciseMetrics, TrackingType, WorkoutSession } from '@fitcircle/shared';

export interface SessionItem extends WorkoutSession {
  userId: string;
}

/** One performed exercise in one completed session (docs/DATABASE.md §3.6). */
export interface HistoryItem {
  userId: string;
  /** `exerciseId#completedAt#sessionId`: time-ordered per exercise. */
  historyKey: string;
  exerciseId: string;
  sessionId: string;
  completedAt: string;
  localDate: string;
  exerciseName: string;
  trackingType: TrackingType;
  sets: { weightKg?: number; reps?: number; durationSec?: number }[];
  metrics: ExerciseMetrics;
}

export interface UserWorkoutState {
  timezone: string;
  activeSessionId?: string;
}
