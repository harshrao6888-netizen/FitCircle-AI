import { describe, expect, it } from 'vitest';
import { isoWeekday, weekStart } from '../dates';
import { dashboardConsistency, weekActivity } from './dashboard';

describe('weeks', () => {
  it('runs Monday to Sunday', () => {
    expect(isoWeekday('2026-12-21')).toBe(1); // Monday
    expect(isoWeekday('2026-12-27')).toBe(7); // Sunday
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across the year end
  });
});

describe('weekActivity', () => {
  it('counts workouts and minutes per day of the current week only', () => {
    const days = weekActivity(
      [
        { localDate: '2026-12-22', durationSec: 3600 },
        { localDate: '2026-12-22', durationSec: 1830 },
        { localDate: '2026-12-24' },
        { localDate: '2026-12-20', durationSec: 3600 }, // last week's Sunday
      ],
      '2026-12-24',
    );
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: '2026-12-21', workouts: 0, minutes: 0 });
    expect(days[1]).toEqual({ date: '2026-12-22', workouts: 2, minutes: 91 });
    expect(days[3]).toEqual({ date: '2026-12-24', workouts: 1, minutes: 0 });
    expect(days[6]!.date).toBe('2026-12-27');
  });
});

describe('dashboardConsistency', () => {
  // Today is Wednesday 2026-12-23; the 4 full weeks are Mon 2026-11-23 … Sun 2026-12-20.
  const today = '2026-12-23';

  it('uses the last 4 full weeks, not the current one', () => {
    const c = dashboardConsistency(
      ['2026-11-22', '2026-11-23', '2026-12-01', '2026-12-20', '2026-12-21'],
      3,
      today,
      '2026-01-01',
    );
    expect(c).toEqual({ from: '2026-11-23', to: '2026-12-20', completed: 3, target: 12, pct: 25 });
  });

  it('caps at 100%', () => {
    const dates = Array.from({ length: 20 }, () => '2026-12-01');
    expect(dashboardConsistency(dates, 2, today, '2026-01-01').pct).toBe(100);
  });

  it('is hidden until the account is 7 days old', () => {
    expect(dashboardConsistency([], 3, today, '2026-12-17').pct).toBeNull();
    expect(dashboardConsistency([], 3, today, '2026-12-16').pct).toBe(0);
  });
});
