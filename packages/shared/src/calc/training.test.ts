import { describe, expect, it } from 'vitest';
import { consistency, muscleBalance, strengthTrend } from './training';

describe('consistency', () => {
  it('counts workouts in the window ending today against the weekly target', () => {
    const dates = ['2026-11-20', '2026-11-21', '2026-12-01', '2026-12-10', '2026-12-18'];
    expect(consistency(dates, 4, 4, '2026-12-18')).toEqual({
      weeks: 4,
      completed: 4,
      target: 16,
      pct: 25,
    });
    // 4 weeks back from Dec 18 starts on Nov 21 (inclusive).
    expect(consistency(['2026-11-21'], 1, 4, '2026-12-18').completed).toBe(1);
    expect(consistency(['2026-11-20'], 1, 4, '2026-12-18').completed).toBe(0);
  });

  it('can exceed 100% and handles a zero target', () => {
    expect(consistency(['2026-12-17', '2026-12-18'], 1, 1, '2026-12-18').pct).toBe(200);
    expect(consistency([], 0, 1, '2026-12-18').pct).toBe(0);
  });
});

describe('muscleBalance', () => {
  const ex = (muscle: string, done: boolean[], skipped = false) => ({
    skipped,
    snapshot: {
      name: 'x',
      trackingType: 'weight_reps' as const,
      primaryMuscle: muscle as 'chest',
      equipment: 'barbell' as const,
    },
    sets: done.map((completed, i) => ({ setId: String(i), completed, reps: 5, weightKg: 50 })),
  });

  it('sums completed sets per primary muscle and ignores skipped exercises', () => {
    expect(
      muscleBalance([
        { exercises: [ex('chest', [true, true, false]), ex('back', [true])] },
        { exercises: [ex('chest', [true]), ex('legs', [true, true], true)] },
      ]),
    ).toEqual({ chest: 3, back: 1 });
  });
});

describe('strengthTrend', () => {
  it('compares the first and last sessions in the window', () => {
    expect(
      strengthTrend([
        { completedAt: '2026-12-10T10:00:00Z', metrics: { topSetWeightKg: 55, volumeKg: 1100 } },
        { completedAt: '2026-11-20T10:00:00Z', metrics: { topSetWeightKg: 50, volumeKg: 1000 } },
        { completedAt: '2026-12-01T10:00:00Z', metrics: { topSetWeightKg: 52.5, volumeKg: 900 } },
      ]),
    ).toEqual({
      sessions: 3,
      from: '2026-11-20T10:00:00Z',
      to: '2026-12-10T10:00:00Z',
      firstTopSetKg: 50,
      lastTopSetKg: 55,
      topSetChangePct: 10,
      firstVolumeKg: 1000,
      lastVolumeKg: 1100,
      volumeChangePct: 10,
    });
  });

  it('needs two sessions and leaves out metrics an exercise does not have', () => {
    expect(strengthTrend([{ completedAt: 'a', metrics: {} }])).toBeUndefined();
    expect(
      strengthTrend([
        { completedAt: 'a', metrics: { maxReps: 10 } },
        { completedAt: 'b', metrics: { maxReps: 12 } },
      ]),
    ).toEqual({ sessions: 2, from: 'a', to: 'b' });
  });
});
