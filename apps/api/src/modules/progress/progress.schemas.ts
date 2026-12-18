import { localDateSchema } from '@fitcircle/shared';
import { z } from 'zod';

export {
  progressCreateSchema,
  progressListQuerySchema,
  progressUpdateSchema,
} from '@fitcircle/shared';
export const progressParamsSchema = z.object({ date: localDateSchema }).strict();
