import { onboardingSchema } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import { onboardingFormSchema, toOnboardingInput } from './onboardingForm';

const base = {
  name: 'Ravi',
  age: 31,
  goalType: 'muscle_gain',
  experienceLevel: 'beginner',
  workoutFrequency: 3,
  dietaryPreference: 'non_vegetarian',
  timezone: 'Asia/Kolkata',
} as const;

describe('onboarding form', () => {
  it('converts imperial input to canonical kg/cm that the API accepts', () => {
    const form = onboardingFormSchema.parse({
      ...base,
      unitSystem: 'imperial',
      heightFt: 5,
      heightIn: 10,
      weight: 180,
      targetWeight: Number.NaN,
    });
    const input = toOnboardingInput(form);
    expect(input.heightCm).toBe(177.8);
    expect(input.currentWeightKg).toBe(81.647);
    expect(input.targetWeightKg).toBeUndefined();
    expect(onboardingSchema.safeParse(input).success).toBe(true);
  });

  it('keeps metric values and drops the custom diet text unless "other"', () => {
    const form = onboardingFormSchema.parse({
      ...base,
      unitSystem: 'metric',
      heightCm: 172,
      weight: 70,
      targetWeight: 75,
      dietaryPreferenceOther: 'ignored',
    });
    expect(toOnboardingInput(form)).toMatchObject({
      heightCm: 172,
      currentWeightKg: 70,
      targetWeightKg: 75,
      dietaryPreferenceOther: undefined,
    });
  });

  it('reports out-of-range values in the chosen units', () => {
    const res = onboardingFormSchema.safeParse({
      ...base,
      unitSystem: 'imperial',
      heightFt: 5,
      weight: 20,
    });
    expect(res.success).toBe(false);
    const msg = res.error!.issues.find((i) => i.path[0] === 'weight')!.message;
    expect(msg).toBe('Enter a weight between 44 and 882 lb');
  });

  it('requires a height', () => {
    const res = onboardingFormSchema.safeParse({ ...base, unitSystem: 'metric', weight: 70 });
    expect(res.error!.issues.some((i) => i.path[0] === 'heightCm')).toBe(true);
  });
});
