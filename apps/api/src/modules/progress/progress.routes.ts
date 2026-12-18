import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { ProgressController } from './progress.controller';
import {
  progressCreateSchema,
  progressListQuerySchema,
  progressParamsSchema,
  progressUpdateSchema,
} from './progress.schemas';
import type { ProgressService } from './progress.service';

export function progressRouter(service: ProgressService): Router {
  const c = new ProgressController(service);
  const params = { params: progressParamsSchema };
  return Router()
    .get('/progress', validate({ query: progressListQuerySchema }), c.list)
    .post('/progress', validate({ body: progressCreateSchema }), c.create)
    .patch('/progress/:date', validate({ ...params, body: progressUpdateSchema }), c.update)
    .delete('/progress/:date', validate(params), c.delete);
}
