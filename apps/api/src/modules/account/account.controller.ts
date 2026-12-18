import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { AccountService } from './account.service';

export class AccountController {
  constructor(private readonly service: AccountService) {}

  delete = async (req: Request, res: Response) => {
    const { userId, accessToken } = requireAuth(req);
    await this.service.deleteAccount(userId, accessToken);
    req.log?.info('Account deleted');
    res.status(204).end();
  };
}
