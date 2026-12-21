import { Router } from 'express';
import { DashboardController } from './dashboard.controller';
import type { DashboardService } from './dashboard.service';

export function dashboardRouter(service: DashboardService): Router {
  const c = new DashboardController(service);
  return Router().get('/dashboard', c.get);
}
