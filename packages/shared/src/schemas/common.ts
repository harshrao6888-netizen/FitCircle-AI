import { z } from 'zod';
import { PAGINATION } from '../constants/api';

/** Calendar date in the user's timezone, e.g. 2026-12-18. */
export const localDateSchema = z.iso.date();

/** Crockford base32 ULID. */
export const ulidSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, 'Invalid ID');

export const paginationQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(PAGINATION.maxLimit).default(PAGINATION.defaultLimit),
    cursor: z.string().min(1).max(2048).optional(),
  })
  .strict();
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
