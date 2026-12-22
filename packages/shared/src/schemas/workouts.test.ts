import { describe, expect, it } from 'vitest';
import { workoutCompleteSchema } from './workouts';

const startedAt = '2026-12-21T11:00:00.000Z';
const completedAt = '2026-12-21T12:00:00.000Z';

describe('workoutCompleteSchema', () => {
  it('accepts both times', () => {
    expect(
      workoutCompleteSchema.safeParse({ expectedVersion: 3, startedAt, completedAt }).success,
    ).toBe(true);
  });

  it('accepts neither time', () => {
    expect(workoutCompleteSchema.safeParse({ expectedVersion: 3 }).success).toBe(true);
    expect(workoutCompleteSchema.safeParse({}).success).toBe(true);
  });

  it('rejects only one time', () => {
    expect(workoutCompleteSchema.safeParse({ completedAt }).success).toBe(false);
    expect(workoutCompleteSchema.safeParse({ startedAt }).success).toBe(false);
  });

  it('rejects non-ISO times', () => {
    expect(
      workoutCompleteSchema.safeParse({ startedAt: '16:30', completedAt: '17:30' }).success,
    ).toBe(false);
  });
});
