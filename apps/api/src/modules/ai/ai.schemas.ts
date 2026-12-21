import { ulidSchema } from '@fitcircle/shared';
import { z } from 'zod';

export {
  aiConversationCreateSchema,
  aiListQuerySchema,
  aiMessageCreateSchema,
} from '@fitcircle/shared';
export const aiConversationParamsSchema = z.object({ id: ulidSchema }).strict();
