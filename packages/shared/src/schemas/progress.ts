import { z } from 'zod';
import { LIMITS, RANGES } from '../constants/limits';
import { PROGRESS_RANGES } from '../dates';
import { localDateSchema, paginationQuerySchema } from './common';
import { bodyWeightKgSchema } from './profile';

const measurementSchema = z.number().min(RANGES.measurementCm.min).max(RANGES.measurementCm.max);
const notesSchema = z.string().trim().max(LIMITS.notesMaxChars);

/** "Not in the future" is checked by the API against the user's timezone. */
export const progressCreateSchema = z
  .object({
    date: localDateSchema,
    weightKg: bodyWeightKgSchema,
    chestCm: measurementSchema.optional(),
    waistCm: measurementSchema.optional(),
    armCm: measurementSchema.optional(),
    notes: notesSchema.optional(),
  })
  .strict();
export type ProgressCreateInput = z.input<typeof progressCreateSchema>;

/** `null` clears an optional field. */
export const progressUpdateSchema = z
  .object({
    weightKg: bodyWeightKgSchema,
    chestCm: measurementSchema.nullable(),
    waistCm: measurementSchema.nullable(),
    armCm: measurementSchema.nullable(),
    notes: notesSchema.nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'No fields to update');
export type ProgressUpdateInput = z.input<typeof progressUpdateSchema>;

export const progressListQuerySchema = z
  .object({
    range: z.enum(PROGRESS_RANGES).default('3m'),
    from: localDateSchema.optional(),
    to: localDateSchema.optional(),
  })
  .strict();

/** Optional local-date bounds plus cursor pagination (workout and exercise history lists). */
export const historyQuerySchema = paginationQuerySchema
  .extend({ from: localDateSchema.optional(), to: localDateSchema.optional() })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '`from` must not be after `to`',
    path: ['from'],
  });
export type HistoryQuery = z.output<typeof historyQuerySchema>;

export const recordsQuerySchema = z.object({ exerciseId: z.string().max(64).optional() }).strict();
