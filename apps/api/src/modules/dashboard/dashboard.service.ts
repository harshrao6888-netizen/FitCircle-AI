import {
  addDays,
  CONSISTENCY_WEEKS,
  dashboardConsistency,
  isoWeekday,
  progressStats,
  weekActivity,
  weekStart,
  type Dashboard,
  type RecordsList,
  type Routine,
  type WorkoutListItem,
} from '@fitcircle/shared';
import { AppError } from '../../utils/errors';
import { localDateIn, utcBounds } from '../../utils/time';
import type { UserItem } from '../profile/profile.types';
import type { SessionItem } from '../workouts/workouts.types';

export const RECENT_LIMIT = 5;
/** Upper bound on completed workouts read for the 5-week window (7 a day is already extreme). */
export const WINDOW_LIMIT = 250;

/** Read-only sources from other modules, all scoped to the authenticated user (userId first). */
export interface DashboardSources {
  user(userId: string): Promise<UserItem | undefined>;
  activeRoutines(userId: string): Promise<Routine[]>;
  session(userId: string, sessionId: string): Promise<SessionItem | undefined>;
  completedSessions(userId: string, bounds: { start: string; end: string }): Promise<SessionItem[]>;
  recentWorkouts(userId: string, limit: number): Promise<WorkoutListItem[]>;
  records(userId: string): Promise<RecordsList>;
}

/** Dashboard (PRD §4.8, docs/DATABASE.md AP25). Every figure comes from shared/calc. */
export class DashboardService {
  constructor(
    private readonly sources: DashboardSources,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async get(userId: string): Promise<Dashboard> {
    const user = await this.sources.user(userId);
    if (!user) throw AppError.notFound('Profile');
    const tz = user.timezone;
    const now = this.clock();
    const today = localDateIn(tz, now);
    const weekday = isoWeekday(today);
    // From the start of the 4 full weeks before this one, through today.
    const windowStart = addDays(weekStart(today), -CONSISTENCY_WEEKS * 7);

    const [routines, active, completed, recentWorkouts, records] = await Promise.all([
      this.sources.activeRoutines(userId),
      user.activeSessionId
        ? this.sources.session(userId, user.activeSessionId)
        : Promise.resolve(undefined),
      this.sources.completedSessions(userId, utcBounds(tz, windowStart, today)),
      this.sources.recentWorkouts(userId, RECENT_LIMIT),
      this.sources.records(userId),
    ]);

    // Weeks and consistency count a workout on the local day it was completed.
    const done = completed.map((s) => ({
      localDate: localDateIn(tz, new Date(s.completedAt!)),
      durationSec: s.durationSec,
    }));
    const days = weekActivity(done, today);
    const routine = routines.find((r) => r.scheduledDays.includes(weekday));

    return {
      greetingName: user.name.trim().split(/\s+/)[0] ?? '',
      today,
      weekday,
      ...(routine
        ? {
            todayRoutine: {
              routineId: routine.routineId,
              name: routine.name,
              exerciseCount: routine.exercises.length,
            },
          }
        : {}),
      restDay: !routine,
      ...(active?.status === 'in_progress'
        ? {
            activeSession: {
              sessionId: active.sessionId,
              startedAt: active.startedAt,
              ...(active.routine ? { routineName: active.routine.name } : {}),
            },
          }
        : {}),
      week: {
        start: days[0]!.date,
        completed: days.reduce((n, d) => n + d.workouts, 0),
        target: user.workoutFrequency,
        days,
      },
      consistency: dashboardConsistency(
        done.map((d) => d.localDate),
        user.workoutFrequency,
        today,
        localDateIn(tz, new Date(user.createdAt)),
      ),
      weight: progressStats(user),
      recentPrs: records.recent.slice(0, RECENT_LIMIT),
      recentWorkouts,
    };
  }
}
