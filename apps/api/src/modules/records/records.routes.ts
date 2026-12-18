import { historyQuerySchema, recordsQuerySchema } from '@fitcircle/shared';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { exerciseParamsSchema } from '../exercises/exercises.schemas';
import { RecordsController } from './records.controller';
import type { RecordsService } from './records.service';

export function recordsRouter(service: RecordsService): Router {
  const c = new RecordsController(service);
  return Router()
    .get('/records', validate({ query: recordsQuerySchema }), c.list)
    .get(
      '/exercises/:id/history',
      validate({ params: exerciseParamsSchema, query: historyQuerySchema }),
      c.exerciseHistory,
    );
}
