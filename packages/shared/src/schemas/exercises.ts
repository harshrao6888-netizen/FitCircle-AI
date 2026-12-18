import { z } from 'zod';
import { EQUIPMENT, MUSCLE_GROUPS, TRACKING_TYPES } from '../constants/enums';
import { LIMITS } from '../constants/limits';

/** System exercises use `sys_<slug>`; custom ones `usr_<ULID>`. */
export const exerciseIdSchema = z
  .string()
  .regex(/^(sys_[a-z0-9-]{2,60}|usr_[0-9A-HJKMNP-TV-Z]{26})$/, 'Invalid exercise ID');

const secondaryMusclesSchema = z
  .array(z.enum(MUSCLE_GROUPS))
  .max(LIMITS.secondaryMuscles)
  .refine((a) => new Set(a).size === a.length, 'Duplicate muscle groups');

const exerciseFields = {
  name: z.string().trim().min(2, 'Name is too short').max(LIMITS.nameMaxChars),
  primaryMuscle: z.enum(MUSCLE_GROUPS),
  secondaryMuscles: secondaryMusclesSchema,
  equipment: z.enum(EQUIPMENT),
  instructions: z.string().trim().max(LIMITS.instructionsMaxChars),
  trackingType: z.enum(TRACKING_TYPES),
};

export const exerciseCreateSchema = z
  .object({
    ...exerciseFields,
    secondaryMuscles: secondaryMusclesSchema.default([]),
    instructions: exerciseFields.instructions.default(''),
  })
  .strict();
export type ExerciseCreateInput = z.input<typeof exerciseCreateSchema>;

export const exerciseUpdateSchema = z
  .object(exerciseFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No fields to update');
export type ExerciseUpdateInput = z.infer<typeof exerciseUpdateSchema>;

export const exerciseListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    muscle: z.enum(MUSCLE_GROUPS).optional(),
    owner: z.enum(['all', 'system', 'mine']).default('all'),
  })
  .strict();
export type ExerciseListQuery = z.infer<typeof exerciseListQuerySchema>;

/** Shape of entries in the seed catalogue (apps/api/src/database/seed/exercises.json). */
export const seedExerciseSchema = z
  .object({
    exerciseId: z.string().regex(/^sys_[a-z0-9-]{2,60}$/),
    ...exerciseFields,
    instructions: exerciseFields.instructions.min(10),
  })
  .strict();
