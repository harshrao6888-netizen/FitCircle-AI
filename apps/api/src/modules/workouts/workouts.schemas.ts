import { ulidSchema } from '@fitcircle/shared';
import { z } from 'zod';

export { workoutCompleteSchema, workoutStartSchema, workoutUpdateSchema } from '@fitcircle/shared';
export const workoutParamsSchema = z.object({ id: ulidSchema }).strict();
