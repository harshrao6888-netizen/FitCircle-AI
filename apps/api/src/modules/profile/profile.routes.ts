import { Router } from 'express';
import type { Database } from '../../database/client';
import { ProfileController } from './profile.controller';
import { ProfileRepository } from './profile.repository';
import { ProfileService } from './profile.service';

export function profileRouter(deps: { db: Database }): Router {
  const controller = new ProfileController(new ProfileService(new ProfileRepository(deps.db)));
  // PATCH body is validated in the service: onboarding vs update schemas depend on stored state.
  return Router().get('/profile', controller.get).patch('/profile', controller.patch);
}
