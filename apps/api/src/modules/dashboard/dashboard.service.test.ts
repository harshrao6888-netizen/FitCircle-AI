import type { Routine } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import type { UserItem } from '../profile/profile.types';
import type { SessionItem } from '../workouts/workouts.types';
import { DashboardService, type DashboardSources } from './dashboard.service';

const user = {
  userId: 'u',
  name: '  Ravi Kumar ',
  timezone: 'Asia/Kolkata',
  workoutFrequency: 3,
  startingWeightKg: 80,
  startingWeightDate: '2026-10-01',
  currentWeightKg: 78,
  currentWeightDate: '2026-12-20',
  activeSessionId: 'stale',
  createdAt: '2026-10-01T00:00:00Z',
} as UserItem;

const completed = (completedAt: string, durationSec = 3600) =>
  ({ sessionId: completedAt, status: 'completed', completedAt, durationSec }) as SessionItem;

function service(sessions: SessionItem[], active?: SessionItem) {
  const calls: { start: string; end: string }[] = [];
  const sources: DashboardSources = {
    user: async () => user,
    activeRoutines: async () =>
      [{ routineId: 'r1', name: 'Legs', scheduledDays: [2], exercises: [{}, {}] }] as Routine[],
    session: async () => active,
    completedSessions: async (_u, bounds) => (calls.push(bounds), sessions),
    recentWorkouts: async () => [],
    records: async () => ({ records: [], recent: [] }),
  };
  // Tuesday 2026-12-22, 10:00 in Kolkata.
  return { svc: new DashboardService(sources, () => new Date('2026-12-22T04:30:00Z')), calls };
}

describe('DashboardService', () => {
  it('counts a workout on the local day it was completed', async () => {
    // 23:30 UTC on Monday is 05:00 Tuesday in Kolkata.
    const { svc, calls } = service([completed('2026-12-21T23:30:00Z', 2700)]);
    const d = await svc.get('u');
    expect(d.greetingName).toBe('Ravi');
    expect(d.todayRoutine).toEqual({ routineId: 'r1', name: 'Legs', exerciseCount: 2 });
    expect(d.week.days[0]).toMatchObject({ date: '2026-12-21', workouts: 0 });
    expect(d.week.days[1]).toMatchObject({ date: '2026-12-22', workouts: 1, minutes: 45 });
    // Reads from Monday 4 weeks back (local midnight) through today.
    expect(calls[0]!.start).toBe('2026-11-22T18:30:00.000Z');
  });

  it('computes consistency over the 4 full weeks before this one', async () => {
    const { svc } = service([
      completed('2026-12-15T10:00:00Z'),
      completed('2026-12-01T10:00:00Z'),
      completed('2026-11-24T10:00:00Z'),
    ]);
    const d = await svc.get('u');
    expect(d.consistency).toEqual({
      from: '2026-11-23',
      to: '2026-12-20',
      completed: 3,
      target: 12,
      pct: 25,
    });
    expect(d.weight).toMatchObject({ changeKg: -2, changePct: -2.5 });
  });

  it('ignores a stale active-session pointer', async () => {
    const { svc } = service([], completed('2026-12-20T10:00:00Z'));
    expect((await svc.get('u')).activeSession).toBeUndefined();
  });
});
