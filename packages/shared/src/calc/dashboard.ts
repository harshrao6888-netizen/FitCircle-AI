import { addDays, daysBetween, weekStart } from '../dates';

export interface DayActivity {
  date: string;
  workouts: number;
  /** Total training minutes, rounded. */
  minutes: number;
}

/** Completed workouts and minutes per day for the week (Mon–Sun) containing `today`. */
export function weekActivity(
  sessions: readonly { localDate: string; durationSec?: number }[],
  today: string,
): DayActivity[] {
  const start = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const day = sessions.filter((s) => s.localDate === date);
    const seconds = day.reduce((sum, s) => sum + (s.durationSec ?? 0), 0);
    return { date, workouts: day.length, minutes: Math.round(seconds / 60) };
  });
}

/** Minimum account age before consistency is shown (PRD §4.8). */
export const CONSISTENCY_MIN_ACCOUNT_DAYS = 7;
export const CONSISTENCY_WEEKS = 4;

export interface DashboardConsistency {
  /** First and last day of the 4 full weeks before the current one. */
  from: string;
  to: string;
  completed: number;
  target: number;
  /** min(100, completed ÷ target × 100), rounded; null until the account is 7 days old. */
  pct: number | null;
}

/**
 * Dashboard consistency (PRD §4.8): completed workouts in the last 4 full Monday–Sunday
 * weeks ÷ (weekly target × 4), capped at 100%. `accountStart` is the local date the
 * account was created.
 */
export function dashboardConsistency(
  sessionDates: readonly string[],
  targetPerWeek: number,
  today: string,
  accountStart: string,
): DashboardConsistency {
  const to = addDays(weekStart(today), -1);
  const from = addDays(to, -(CONSISTENCY_WEEKS * 7 - 1));
  const completed = sessionDates.filter((d) => d >= from && d <= to).length;
  const target = targetPerWeek * CONSISTENCY_WEEKS;
  const oldEnough = daysBetween(accountStart, today) >= CONSISTENCY_MIN_ACCOUNT_DAYS;
  return {
    from,
    to,
    completed,
    target,
    pct: oldEnough && target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : null,
  };
}
