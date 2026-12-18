import type { HistoryQuery } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { RecordsService } from './records.service';

export class RecordsController {
  constructor(private readonly service: RecordsService) {}

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { exerciseId } = req.valid!.query as { exerciseId?: string };
    res.json({ data: await this.service.list(userId, exerciseId) });
  };

  exerciseHistory = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { id } = req.valid!.params as { id: string };
    const { data, nextCursor } = await this.service.exerciseHistory(
      userId,
      id,
      req.valid!.query as HistoryQuery,
    );
    res.json({ data, meta: nextCursor ? { nextCursor } : {} });
  };
}
