import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { ExercisesController } from './exercises.controller';
import {
  exerciseCreateSchema,
  exerciseListQuerySchema,
  exerciseParamsSchema,
  exerciseUpdateSchema,
} from './exercises.schemas';
import type { ExercisesService } from './exercises.service';

export function exercisesRouter(service: ExercisesService): Router {
  const c = new ExercisesController(service);
  const params = { params: exerciseParamsSchema };
  return Router()
    .get('/exercises', validate({ query: exerciseListQuerySchema }), c.list)
    .post('/exercises', validate({ body: exerciseCreateSchema }), c.create)
    .get('/exercises/:id', validate(params), c.get)
    .patch('/exercises/:id', validate({ ...params, body: exerciseUpdateSchema }), c.update)
    .delete('/exercises/:id', validate(params), c.archive);
}
