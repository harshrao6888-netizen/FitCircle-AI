import type { ProgressRange } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { ProgressCreate, ProgressService, ProgressUpdate } from './progress.service';

const dateOf = (req: Request) => (req.valid!.params as { date: string }).date;

export class ProgressController {
  constructor(private readonly service: ProgressService) {}

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const q = req.valid!.query as { range: ProgressRange; from?: string; to?: string };
    res.json({ data: await this.service.list(userId, q) });
  };

  create = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res
      .status(201)
      .json({ data: await this.service.create(userId, req.valid!.body as ProgressCreate) });
  };

  update = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({
      data: await this.service.update(userId, dateOf(req), req.valid!.body as ProgressUpdate),
    });
  };

  delete = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.service.delete(userId, dateOf(req));
    res.status(204).end();
  };
}
