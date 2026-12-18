import type { GoalCreateInput, GoalUpdateInput } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { GoalsService } from './goals.service';

export class GoalsController {
  constructor(private readonly service: GoalsService) {}

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.list(userId) });
  };

  create = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res
      .status(201)
      .json({ data: await this.service.create(userId, req.valid!.body as GoalCreateInput) });
  };

  update = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { id } = req.valid!.params as { id: string };
    res.json({ data: await this.service.update(userId, id, req.valid!.body as GoalUpdateInput) });
  };
}
