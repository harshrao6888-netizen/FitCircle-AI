import { exerciseIdSchema } from '@fitcircle/shared';
import { z } from 'zod';

export {
  exerciseCreateSchema,
  exerciseListQuerySchema,
  exerciseUpdateSchema,
} from '@fitcircle/shared';
export const exerciseParamsSchema = z.object({ id: exerciseIdSchema }).strict();
