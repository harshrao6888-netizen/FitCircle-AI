import type { TrackingType } from '../constants/enums';
import type { ExerciseRecords, NewRecord, RecordType } from '../calc/records';
import type { ProgressStats } from '../calc/progress';
import type { ExerciseMetrics, WorkoutSession, WorkoutSummary } from './training';

export interface ProgressEntry {
  date: string;
  weightKg: number;
  chestCm?: number;
  waistCm?: number;
  armCm?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProgressList {
  entries: ProgressEntry[];
  stats: ProgressStats;
  from?: string;
  to: string;
}

/** Stored PR item for one exercise. */
export interface PersonalRecord extends ExerciseRecords {
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  updatedAt: string;
}

/** A single record achievement (for "recent PRs"). */
export interface RecordEvent {
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  type: RecordType;
  value: NewRecord['value'];
  sessionId: string;
  achievedAt: string;
}

export interface RecordsList {
  records: PersonalRecord[];
  recent: RecordEvent[];
}

/** A record set during a particular workout. */
export interface SessionRecord extends NewRecord {
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
}

/** Row in the workout history list. */
export interface WorkoutListItem {
  sessionId: string;
  routine?: WorkoutSession['routine'];
  startedAt: string;
  completedAt: string;
  localDate: string;
  durationSec?: number;
  summary?: WorkoutSummary;
  exerciseNames: string[];
}

/** One past performance of an exercise. */
export interface ExerciseHistoryEntry {
  sessionId: string;
  completedAt: string;
  localDate: string;
  exerciseName: string;
  trackingType: TrackingType;
  sets: { weightKg?: number; reps?: number; durationSec?: number }[];
  metrics: ExerciseMetrics;
}

export interface ExerciseHistory {
  entries: ExerciseHistoryEntry[];
  record: PersonalRecord | null;
}
