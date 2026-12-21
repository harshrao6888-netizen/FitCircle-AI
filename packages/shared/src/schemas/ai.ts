import { z } from 'zod';
import { LIMITS } from '../constants/limits';
import { paginationQuerySchema } from './common';

export const aiConversationCreateSchema = z
  .object({ title: z.string().trim().min(1).max(LIMITS.nameMaxChars).optional() })
  .strict();
export type AiConversationCreateInput = z.input<typeof aiConversationCreateSchema>;

export const aiMessageCreateSchema = z
  .object({ content: z.string().trim().min(1).max(LIMITS.aiMessageMaxChars) })
  .strict();
export type AiMessageCreateInput = z.input<typeof aiMessageCreateSchema>;

export const aiListQuerySchema = paginationQuerySchema;
