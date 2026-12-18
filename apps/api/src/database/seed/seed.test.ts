import { MUSCLE_GROUPS, seedExerciseSchema, TRACKING_TYPES } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import seed from './exercises.json' with { type: 'json' };

describe('exercise seed catalogue', () => {
  const exercises = z.array(seedExerciseSchema).parse(seed);

  it('is valid and has unique IDs and names', () => {
    expect(exercises.length).toBeGreaterThanOrEqual(80);
    expect(new Set(exercises.map((e) => e.exerciseId)).size).toBe(exercises.length);
    expect(new Set(exercises.map((e) => e.name.toLowerCase())).size).toBe(exercises.length);
  });

  it('covers every muscle category and tracking type', () => {
    for (const m of MUSCLE_GROUPS)
      expect(
        exercises.some((e) => e.primaryMuscle === m),
        m,
      ).toBe(true);
    for (const t of TRACKING_TYPES)
      expect(
        exercises.some((e) => e.trackingType === t),
        t,
      ).toBe(true);
  });

  it('does not list the primary muscle as a secondary one', () => {
    for (const e of exercises) expect(e.secondaryMuscles, e.name).not.toContain(e.primaryMuscle);
  });
});
