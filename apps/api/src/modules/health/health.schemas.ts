import { z } from 'zod';

export const healthQuerySchema = z.object({ deep: z.enum(['0', '1']).optional() }).strict();
export type HealthQuery = z.infer<typeof healthQuerySchema>;
