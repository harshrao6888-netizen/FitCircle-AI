import {
  DIETARY_PREFERENCES,
  EXPERIENCE_LEVELS,
  FITNESS_GOALS,
  GENDERS,
  RANGES,
  UNIT_SYSTEMS,
  displayLength,
  displayWeight,
  parseLength,
  parseWeight,
  type OnboardingInput,
  type UnitSystem,
} from '@fitcircle/shared';
import { z } from 'zod';

const num = (msg = 'Enter a number') => z.number({ error: msg });
const optionalNum = z.preprocess(
  (v) => (typeof v === 'number' && Number.isNaN(v) ? undefined : v),
  z.number().optional(),
);

/** Form values are in the user's chosen units; converted to canonical units on submit. */
export const onboardingFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(100),
    age: num('Enter your age')
      .int('Whole years only')
      .min(13, 'You must be at least 13')
      .max(100, 'Enter a valid age'),
    gender: z.enum(GENDERS).optional(),
    unitSystem: z.enum(UNIT_SYSTEMS),
    heightCm: optionalNum,
    heightFt: optionalNum,
    heightIn: optionalNum,
    weight: num('Enter your current weight'),
    targetWeight: optionalNum,
    goalType: z.enum(FITNESS_GOALS, { error: 'Choose a goal' }),
    experienceLevel: z.enum(EXPERIENCE_LEVELS, { error: 'Choose your experience' }),
    workoutFrequency: num().int().min(1).max(7),
    dietaryPreference: z.enum(DIETARY_PREFERENCES, { error: 'Choose a preference' }),
    dietaryPreferenceOther: z.string().trim().max(100).optional(),
    timezone: z.string().min(1, 'Choose your timezone'),
  })
  .superRefine((v, ctx) => {
    const height = heightToCm(v);
    if (height === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [v.unitSystem === 'metric' ? 'heightCm' : 'heightFt'],
        message: 'Enter your height',
      });
    } else if (height < RANGES.heightCm.min || height > RANGES.heightCm.max) {
      const [lo, hi] = [RANGES.heightCm.min, RANGES.heightCm.max].map((c) =>
        displayLength(c, v.unitSystem, 0),
      );
      ctx.addIssue({
        code: 'custom',
        path: [v.unitSystem === 'metric' ? 'heightCm' : 'heightFt'],
        message: `Height must be between ${lo} and ${hi} ${v.unitSystem === 'metric' ? 'cm' : 'in'}`,
      });
    }
    const range = weightRange(v.unitSystem);
    for (const key of ['weight', 'targetWeight'] as const) {
      const w = v[key];
      if (w === undefined || Number.isNaN(w)) continue;
      const kg = parseWeight(w, v.unitSystem);
      if (kg < RANGES.bodyWeightKg.min || kg > RANGES.bodyWeightKg.max) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `Enter a weight between ${range.min} and ${range.max} ${range.unit}`,
        });
      }
    }
  });

export type OnboardingFormValues = z.input<typeof onboardingFormSchema>;
export type OnboardingFormOutput = z.output<typeof onboardingFormSchema>;

export function weightRange(system: UnitSystem) {
  return {
    min: displayWeight(RANGES.bodyWeightKg.min, system, 0),
    max: displayWeight(RANGES.bodyWeightKg.max, system, 0),
    unit: system === 'metric' ? 'kg' : 'lb',
  };
}

export function heightToCm(
  v: Pick<OnboardingFormOutput, 'unitSystem' | 'heightCm' | 'heightFt' | 'heightIn'>,
) {
  if (v.unitSystem === 'metric') return v.heightCm;
  if (v.heightFt === undefined) return undefined;
  return parseLength(v.heightFt * 12 + (v.heightIn ?? 0), 'imperial');
}

/** Convert validated form values to the API payload (canonical kg/cm). */
export function toOnboardingInput(v: OnboardingFormOutput): OnboardingInput {
  return {
    name: v.name,
    age: v.age,
    gender: v.gender,
    heightCm: heightToCm(v)!,
    currentWeightKg: parseWeight(v.weight, v.unitSystem),
    targetWeightKg:
      v.targetWeight === undefined ? undefined : parseWeight(v.targetWeight, v.unitSystem),
    goalType: v.goalType,
    experienceLevel: v.experienceLevel,
    workoutFrequency: v.workoutFrequency,
    dietaryPreference: v.dietaryPreference,
    dietaryPreferenceOther:
      v.dietaryPreference === 'other' && v.dietaryPreferenceOther
        ? v.dietaryPreferenceOther
        : undefined,
    unitSystem: v.unitSystem,
    timezone: v.timezone,
  };
}

/** Fields validated before leaving each step. */
export const STEP_FIELDS: (keyof OnboardingFormValues)[][] = [
  ['name', 'age', 'gender', 'unitSystem'],
  ['heightCm', 'heightFt', 'heightIn', 'weight', 'targetWeight'],
  ['goalType', 'experienceLevel', 'workoutFrequency'],
  ['dietaryPreference', 'dietaryPreferenceOther', 'timezone'],
];

export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function allTimezones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return ['UTC'];
  }
}
