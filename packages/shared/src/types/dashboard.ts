import type { DashboardConsistency, DayActivity, ProgressStats } from '../calc';
import type { Weekday } from '../constants/enums';
import type { RecordEvent, WorkoutListItem } from './progress';

/** GET /dashboard (PRD §4.8). All dates are the user's local dates. */
export interface Dashboard {
  greetingName: string;
  today: string;
  weekday: Weekday;
  /** The active routine scheduled for today; absent on a rest day. */
  todayRoutine?: { routineId: string; name: string; exerciseCount: number };
  restDay: boolean;
  activeSession?: { sessionId: string; startedAt: string; routineName?: string };
  week: { start: string; completed: number; target: number; days: DayActivity[] };
  consistency: DashboardConsistency;
  weight: ProgressStats;
  /** 5 most recent PR events. */
  recentPrs: RecordEvent[];
  /** 5 most recent completed workouts. */
  recentWorkouts: WorkoutListItem[];
}
