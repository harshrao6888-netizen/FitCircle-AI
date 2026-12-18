import type { Routine } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { RoutineCreate, RoutinesService, RoutineUpdate } from './routines.service';

const idOf = (req: Request) => (req.valid!.params as { id: string }).id;

export class RoutinesController {
  constructor(private readonly service: RoutinesService) {}

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { status } = req.valid!.query as { status: Routine['status'] };
    res.json({ data: await this.service.list(userId, status) });
  };

  get = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.get(userId, idOf(req)) });
  };

  create = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res
      .status(201)
      .json({ data: await this.service.create(userId, req.valid!.body as RoutineCreate) });
  };

  update = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({
      data: await this.service.update(userId, idOf(req), req.valid!.body as RoutineUpdate),
    });
  };

  archive = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.service.archive(userId, idOf(req));
    res.status(204).end();
  };

  duplicate = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { name } = req.valid!.body as { name?: string };
    res.status(201).json({ data: await this.service.duplicate(userId, idOf(req), name) });
  };
}
