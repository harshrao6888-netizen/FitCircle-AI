import { z } from 'zod';
import {
  DIETARY_PREFERENCES,
  EXPERIENCE_LEVELS,
  FITNESS_GOALS,
  GENDERS,
  UNIT_SYSTEMS,
} from '../constants/enums';
import { LIMITS, RANGES } from '../constants/limits';

/** True if the runtime recognises the IANA timezone name. */
export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z.string().min(1).max(64).refine(isValidTimezone, 'Unknown timezone');

export const nameSchema = z.string().trim().min(1, 'Name is required').max(LIMITS.nameMaxChars);
export const ageSchema = z.number().int().min(13, 'You must be at least 13').max(100);
export const heightCmSchema = z.number().min(RANGES.heightCm.min).max(RANGES.heightCm.max);
export const bodyWeightKgSchema = z
  .number()
  .min(RANGES.bodyWeightKg.min)
  .max(RANGES.bodyWeightKg.max);
export const workoutFrequencySchema = z.number().int().min(1).max(7);

const dietOtherSchema = z.string().trim().max(100);

/** Full payload for the first PATCH /profile (onboarding). Canonical units. */
export const onboardingSchema = z
  .object({
    name: nameSchema,
    age: ageSchema,
    gender: z.enum(GENDERS).optional(),
    heightCm: heightCmSchema,
    currentWeightKg: bodyWeightKgSchema,
    targetWeightKg: bodyWeightKgSchema.optional(),
    goalType: z.enum(FITNESS_GOALS),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    workoutFrequency: workoutFrequencySchema,
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    dietaryPreferenceOther: dietOtherSchema.optional(),
    unitSystem: z.enum(UNIT_SYSTEMS),
    timezone: timezoneSchema,
  })
  .strict();
export type OnboardingInput = z.infer<typeof onboardingSchema>;

/**
 * Later profile edits. Goals and target weight change via /goals; weight via /progress (Phase 5).
 * `null` clears an optional field.
 */
export const profileUpdateSchema = z
  .object({
    name: nameSchema,
    age: ageSchema,
    gender: z.enum(GENDERS).nullable(),
    heightCm: heightCmSchema,
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    workoutFrequency: workoutFrequencySchema,
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    dietaryPreferenceOther: dietOtherSchema.nullable(),
    unitSystem: z.enum(UNIT_SYSTEMS),
    timezone: timezoneSchema,
    aiConsent: z.object({ granted: z.boolean() }).strict(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No fields to update');
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const goalCreateSchema = z
  .object({
    goalType: z.enum(FITNESS_GOALS),
    targetWeightKg: bodyWeightKgSchema.optional(),
  })
  .strict();
export type GoalCreateInput = z.infer<typeof goalCreateSchema>;

export const goalUpdateSchema = z
  .object({ targetWeightKg: bodyWeightKgSchema.nullable() })
  .strict();
export type GoalUpdateInput = z.infer<typeof goalUpdateSchema>;

export const accountDeleteSchema = z.object({ confirm: z.literal('DELETE') }).strict();
