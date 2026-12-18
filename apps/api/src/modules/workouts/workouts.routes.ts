import { historyQuerySchema } from '@fitcircle/shared';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { WorkoutsController } from './workouts.controller';
import {
  workoutCompleteSchema,
  workoutParamsSchema,
  workoutStartSchema,
  workoutUpdateSchema,
} from './workouts.schemas';
import type { WorkoutsService } from './workouts.service';

export function workoutsRouter(service: WorkoutsService): Router {
  const c = new WorkoutsController(service);
  const params = { params: workoutParamsSchema };
  return Router()
    .get('/workouts', validate({ query: historyQuerySchema }), c.list)
    .post('/workouts', validate({ body: workoutStartSchema }), c.start)
    .get('/workouts/active', c.active)
    .get('/workouts/:id', validate(params), c.get)
    .patch('/workouts/:id', validate({ ...params, body: workoutUpdateSchema }), c.update)
    .post(
      '/workouts/:id/complete',
      validate({ ...params, body: workoutCompleteSchema }),
      c.complete,
    )
    .post('/workouts/:id/discard', validate(params), c.discard)
    .delete('/workouts/:id', validate(params), c.delete);
}
