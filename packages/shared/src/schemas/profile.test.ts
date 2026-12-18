import { describe, expect, it } from 'vitest';
import {
  goalUpdateSchema,
  isValidTimezone,
  onboardingSchema,
  profileUpdateSchema,
} from './profile';

const valid = {
  name: 'Asha',
  age: 28,
  heightCm: 165,
  currentWeightKg: 62.5,
  goalType: 'strength_improvement',
  experienceLevel: 'intermediate',
  workoutFrequency: 4,
  dietaryPreference: 'vegetarian',
  unitSystem: 'metric',
  timezone: 'Asia/Kolkata',
} as const;

describe('profile schemas', () => {
  it('accepts a complete onboarding payload', () => {
    expect(onboardingSchema.parse(valid)).toEqual(valid);
  });

  it('rejects out-of-range values, unknown fields and client user IDs', () => {
    expect(onboardingSchema.safeParse({ ...valid, age: 9 }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, currentWeightKg: 5 }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, workoutFrequency: 8 }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, timezone: 'Mars/Base' }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, userId: 'someone-else' }).success).toBe(false);
  });

  it('requires at least one field for profile updates and blocks goal changes there', () => {
    expect(profileUpdateSchema.safeParse({}).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ name: 'A' }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ gender: null }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ goalType: 'fat_loss' }).success).toBe(false);
  });

  it('allows clearing the target weight', () => {
    expect(goalUpdateSchema.parse({ targetWeightKg: null })).toEqual({ targetWeightKg: null });
  });

  it('validates IANA timezones', () => {
    expect(isValidTimezone('Europe/London')).toBe(true);
    expect(isValidTimezone('Nowhere/Land')).toBe(false);
  });
});
