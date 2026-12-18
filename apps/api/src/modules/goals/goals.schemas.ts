import { ulidSchema } from '@fitcircle/shared';
import { z } from 'zod';

export { goalCreateSchema, goalUpdateSchema } from '@fitcircle/shared';
export const goalParamsSchema = z.object({ id: ulidSchema }).strict();
