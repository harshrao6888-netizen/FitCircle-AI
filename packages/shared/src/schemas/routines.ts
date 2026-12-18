import { z } from 'zod';
import { ROUTINE_STATUSES, type Weekday } from '../constants/enums';
import { LIMITS, RANGES } from '../constants/limits';
import { ulidSchema } from './common';
import { exerciseIdSchema } from './exercises';

/** ISO weekday: 1 = Monday … 7 = Sunday. */
const weekdaySchema = z
  .number()
  .int()
  .min(1)
  .max(7)
  .transform((d) => d as Weekday);

export const scheduledDaysSchema = z
  .array(weekdaySchema)
  .max(7)
  .refine((a) => new Set(a).size === a.length, 'Duplicate days')
  .transform((a) => [...a].sort((x, y) => x - y));

/** Planned target for one set. Which fields apply depends on the exercise's tracking type. */
export const routineSetTargetSchema = z
  .object({
    reps: z.number().int().min(RANGES.plannedReps.min).max(RANGES.plannedReps.max).optional(),
    weightKg: z.number().min(0).max(RANGES.liftWeightKg.max).optional(),
    durationSec: z.number().int().min(1).max(RANGES.durationSec.max).optional(),
  })
  .strict();
export type RoutineSetTargetInput = z.input<typeof routineSetTargetSchema>;

/** One planned exercise in a routine. Per-tracking-type rules are enforced by the API service. */
export const routineExerciseInputSchema = z
  .object({
    entryId: ulidSchema.optional(),
    exerciseId: exerciseIdSchema,
    sets: z
      .array(routineSetTargetSchema)
      .min(RANGES.plannedSets.min, 'Add at least one set')
      .max(RANGES.plannedSets.max),
    restSec: z.number().int().min(RANGES.restSec.min).max(RANGES.restSec.max).default(90),
  })
  .strict();
export type RoutineExerciseInput = z.input<typeof routineExerciseInputSchema>;

const routineExercisesSchema = z.array(routineExerciseInputSchema).max(LIMITS.exercisesPerSession);
const routineNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the routine a name')
  .max(LIMITS.nameMaxChars);
const descriptionSchema = z.string().trim().max(LIMITS.descriptionMaxChars);

export const routineCreateSchema = z
  .object({
    name: routineNameSchema,
    description: descriptionSchema.optional(),
    scheduledDays: scheduledDaysSchema.default([]),
    exercises: routineExercisesSchema.default([]),
  })
  .strict();
export type RoutineCreateInput = z.input<typeof routineCreateSchema>;

export const routineUpdateSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    name: routineNameSchema.optional(),
    description: descriptionSchema.nullable().optional(),
    scheduledDays: scheduledDaysSchema.optional(),
    exercises: routineExercisesSchema.optional(),
  })
  .strict();
export type RoutineUpdateInput = z.input<typeof routineUpdateSchema>;

export const routineDuplicateSchema = z.object({ name: routineNameSchema.optional() }).strict();

export const routineListQuerySchema = z
  .object({ status: z.enum(ROUTINE_STATUSES).default('active') })
  .strict();
