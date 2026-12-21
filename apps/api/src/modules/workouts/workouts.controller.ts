import type { HistoryQuery, WorkoutCompleteInput as WorkoutComplete } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { WorkoutsService, WorkoutUpdate } from './workouts.service';

const idOf = (req: Request) => (req.valid!.params as { id: string }).id;

export class WorkoutsController {
  constructor(private readonly service: WorkoutsService) {}

  start = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { routineId } = req.valid!.body as { routineId?: string };
    res.status(201).json({ data: await this.service.start(userId, routineId) });
  };

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { items, nextCursor } = await this.service.list(userId, req.valid!.query as HistoryQuery);
    res.json({ data: items, meta: nextCursor ? { nextCursor } : {} });
  };

  active = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.active(userId) });
  };

  get = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.get(userId, idOf(req)) });
  };

  update = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({
      data: await this.service.update(userId, idOf(req), req.valid!.body as WorkoutUpdate),
    });
  };

  complete = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { expectedVersion, startedAt, completedAt } = req.valid!.body as WorkoutComplete;
    const times = startedAt && completedAt ? { startedAt, completedAt } : undefined;
    res.json({ data: await this.service.complete(userId, idOf(req), expectedVersion, times) });
  };

  discard = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.service.discard(userId, idOf(req));
    res.status(204).end();
  };

  delete = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.service.delete(userId, idOf(req));
    res.status(204).end();
  };
}
