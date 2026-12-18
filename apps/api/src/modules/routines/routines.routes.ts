import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { RoutinesController } from './routines.controller';
import {
  routineCreateSchema,
  routineDuplicateSchema,
  routineListQuerySchema,
  routineParamsSchema,
  routineUpdateSchema,
} from './routines.schemas';
import type { RoutinesService } from './routines.service';

export function routinesRouter(service: RoutinesService): Router {
  const c = new RoutinesController(service);
  const params = { params: routineParamsSchema };
  return Router()
    .get('/routines', validate({ query: routineListQuerySchema }), c.list)
    .post('/routines', validate({ body: routineCreateSchema }), c.create)
    .get('/routines/:id', validate(params), c.get)
    .patch('/routines/:id', validate({ ...params, body: routineUpdateSchema }), c.update)
    .delete('/routines/:id', validate(params), c.archive)
    .post(
      '/routines/:id/duplicate',
      validate({ ...params, body: routineDuplicateSchema }),
      c.duplicate,
    );
}
