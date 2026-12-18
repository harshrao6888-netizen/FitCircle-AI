import {
  DIETARY_PREFERENCES,
  EXPERIENCE_LEVELS,
  GENDERS,
  RANGES,
  UNIT_SYSTEMS,
  cmToIn,
  displayLength,
  type Profile,
  type ProfileUpdateInput,
} from '@fitcircle/shared';
import { z } from 'zod';
import { heightToCm } from '@/features/onboarding/onboardingForm';

const optionalNum = z.preprocess(
  (v) => (typeof v === 'number' && Number.isNaN(v) ? undefined : v),
  z.number().optional(),
);

export const profileFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name').max(100),
    age: z.number({ error: 'Enter your age' }).int().min(13, 'You must be at least 13').max(100),
    gender: z.enum(GENDERS).optional(),
    unitSystem: z.enum(UNIT_SYSTEMS),
    heightCm: optionalNum,
    heightFt: optionalNum,
    heightIn: optionalNum,
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    workoutFrequency: z.number().int().min(1).max(7),
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    dietaryPreferenceOther: z.string().trim().max(100).optional(),
    timezone: z.string().min(1),
  })
  .superRefine((v, ctx) => {
    const cm = heightToCm(v);
    const path = [v.unitSystem === 'metric' ? 'heightCm' : 'heightFt'];
    if (cm === undefined) ctx.addIssue({ code: 'custom', path, message: 'Enter your height' });
    else if (cm < RANGES.heightCm.min || cm > RANGES.heightCm.max) {
      const [lo, hi] = [RANGES.heightCm.min, RANGES.heightCm.max].map((c) =>
        displayLength(c, v.unitSystem, 0),
      );
      ctx.addIssue({
        code: 'custom',
        path,
        message: `Height must be between ${lo} and ${hi} ${v.unitSystem === 'metric' ? 'cm' : 'in'}`,
      });
    }
  });

export type ProfileFormValues = z.input<typeof profileFormSchema>;
export type ProfileFormOutput = z.output<typeof profileFormSchema>;

/** Height fields for the chosen unit system from canonical cm. */
export function heightFields(cm: number, system: 'metric' | 'imperial') {
  if (system === 'metric')
    return { heightCm: Math.round(cm * 10) / 10, heightFt: undefined, heightIn: undefined };
  const total = Math.round(cmToIn(cm));
  return { heightCm: undefined, heightFt: Math.floor(total / 12), heightIn: total % 12 };
}

export function profileToForm(p: Profile): ProfileFormValues {
  return {
    name: p.name,
    age: p.age,
    gender: p.gender,
    unitSystem: p.unitSystem,
    ...heightFields(p.heightCm, p.unitSystem),
    experienceLevel: p.experienceLevel,
    workoutFrequency: p.workoutFrequency,
    dietaryPreference: p.dietaryPreference,
    dietaryPreferenceOther: p.dietaryPreferenceOther ?? '',
    timezone: p.timezone,
  };
}

export function formToUpdate(v: ProfileFormOutput): ProfileUpdateInput {
  return {
    name: v.name,
    age: v.age,
    gender: v.gender ?? null,
    heightCm: heightToCm(v)!,
    unitSystem: v.unitSystem,
    experienceLevel: v.experienceLevel,
    workoutFrequency: v.workoutFrequency,
    dietaryPreference: v.dietaryPreference,
    dietaryPreferenceOther:
      v.dietaryPreference === 'other' && v.dietaryPreferenceOther ? v.dietaryPreferenceOther : null,
    timezone: v.timezone,
  };
}
