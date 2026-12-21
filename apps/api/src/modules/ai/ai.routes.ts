import { Router } from 'express';
import { createUserRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { AIController } from './ai.controller';
import {
  aiConversationCreateSchema,
  aiConversationParamsSchema,
  aiListQuerySchema,
  aiMessageCreateSchema,
} from './ai.schemas';
import type { AIService } from './AIService';
import type { ConversationService } from './conversations/ConversationService';

/** Burst limit on coach messages: 5 per minute per user (in memory, single instance). */
export const AI_BURST = { windowMs: 60_000, limit: 5 };

export function aiRouter(ai: AIService, conversations: ConversationService): Router {
  const c = new AIController(ai, conversations);
  const params = { params: aiConversationParamsSchema };
  return Router()
    .post('/ai/conversations', validate({ body: aiConversationCreateSchema }), c.create)
    .get('/ai/conversations', validate({ query: aiListQuerySchema }), c.list)
    .get(
      '/ai/conversations/:id/messages',
      validate({ ...params, query: aiListQuerySchema }),
      c.messages,
    )
    .post(
      '/ai/conversations/:id/messages',
      createUserRateLimiter(AI_BURST),
      validate({ ...params, body: aiMessageCreateSchema }),
      c.send,
    )
    .delete('/ai/conversations/:id', validate(params), c.delete);
}
