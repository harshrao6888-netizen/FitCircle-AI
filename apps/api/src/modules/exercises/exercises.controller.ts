import type {
  ExerciseCreateInput,
  ExerciseListQuery,
  ExerciseUpdateInput,
} from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { ExercisesService } from './exercises.service';

const idOf = (req: Request) => (req.valid!.params as { id: string }).id;

export class ExercisesController {
  constructor(private readonly service: ExercisesService) {}

  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.list(userId, req.valid!.query as ExerciseListQuery) });
  };

  get = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.get(userId, idOf(req)) });
  };

  create = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res
      .status(201)
      .json({ data: await this.service.create(userId, req.valid!.body as ExerciseCreateInput) });
  };

  update = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({
      data: await this.service.update(userId, idOf(req), req.valid!.body as ExerciseUpdateInput),
    });
  };

  archive = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.service.archive(userId, idOf(req));
    res.status(204).end();
  };
}
