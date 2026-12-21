import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { DashboardService } from './dashboard.service';

export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  get = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.get(userId) });
  };
}
