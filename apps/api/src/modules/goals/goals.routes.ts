import { Router } from 'express';
import type { Database } from '../../database/client';
import { validate } from '../../middleware/validate';
import { ProfileRepository } from '../profile/profile.repository';
import { GoalsController } from './goals.controller';
import { GoalsRepository } from './goals.repository';
import { goalCreateSchema, goalParamsSchema, goalUpdateSchema } from './goals.schemas';
import { GoalsService } from './goals.service';

export function goalsRouter(deps: { db: Database }): Router {
  const controller = new GoalsController(
    new GoalsService(new GoalsRepository(deps.db), new ProfileRepository(deps.db)),
  );
  return Router()
    .get('/goals', controller.list)
    .post('/goals', validate({ body: goalCreateSchema }), controller.create)
    .patch(
      '/goals/:id',
      validate({ params: goalParamsSchema, body: goalUpdateSchema }),
      controller.update,
    );
}
