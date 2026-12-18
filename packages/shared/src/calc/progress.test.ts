import { describe, expect, it } from 'vitest';
import { progressStats } from './progress';

const profile = {
  startingWeightKg: 80,
  startingWeightDate: '2026-10-01',
  currentWeightKg: 77.5,
  currentWeightDate: '2026-12-15',
  targetWeightKg: 75,
};

describe('progressStats', () => {
  it('computes change, percentage and distance to target', () => {
    expect(progressStats(profile)).toEqual({
      ...profile,
      changeKg: -2.5,
      changePct: -3.1,
      toTargetKg: -2.5,
    });
  });

  it('adds the change within the period when it has two entries', () => {
    const s = progressStats(profile, [
      { date: '2026-12-15', weightKg: 77.5 },
      { date: '2026-12-01', weightKg: 78.4 },
    ]);
    expect(s.periodChangeKg).toBe(-0.9);
    expect(
      progressStats(profile, [{ date: '2026-12-15', weightKg: 77.5 }]).periodChangeKg,
    ).toBeUndefined();
  });

  it('omits target fields without a target', () => {
    const { targetWeightKg: _t, ...rest } = profile;
    const s = progressStats(rest);
    expect(s).not.toHaveProperty('targetWeightKg');
    expect(s).not.toHaveProperty('toTargetKg');
  });
});
