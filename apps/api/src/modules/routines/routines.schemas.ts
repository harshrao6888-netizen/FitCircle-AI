import { ulidSchema } from '@fitcircle/shared';
import { z } from 'zod';

export {
  routineCreateSchema,
  routineDuplicateSchema,
  routineListQuerySchema,
  routineUpdateSchema,
} from '@fitcircle/shared';
export const routineParamsSchema = z.object({ id: ulidSchema }).strict();
