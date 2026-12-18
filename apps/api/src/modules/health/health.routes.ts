import { Router } from 'express';
import type { Database } from '../../database/client';
import { validate } from '../../middleware/validate';
import { HealthController } from './health.controller';
import { HealthRepository } from './health.repository';
import { healthQuerySchema } from './health.schemas';
import { HealthService } from './health.service';

export function healthRouter(deps: { db: Database; version: string }): Router {
  const controller = new HealthController(
    new HealthService(new HealthRepository(deps.db), deps.version),
  );
  return Router().get('/health', validate({ query: healthQuerySchema }), controller.get);
}
