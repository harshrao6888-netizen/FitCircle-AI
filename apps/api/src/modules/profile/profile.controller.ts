import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { ProfileService } from './profile.service';

export class ProfileController {
  constructor(private readonly service: ProfileService) {}

  get = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    res.json({ data: await this.service.getProfile(userId) });
  };

  patch = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { profile, created } = await this.service.patchProfile(userId, req.body);
    res.status(created ? 201 : 200).json({ data: profile });
  };
}
