import { accountDeleteSchema } from '@fitcircle/shared';
import { Router } from 'express';
import type { IdentityProvider } from '../../auth/identityProvider';
import type { Database } from '../../database/client';
import { validate } from '../../middleware/validate';
import { AccountController } from './account.controller';
import { AccountRepository } from './account.repository';
import { AccountService } from './account.service';

export function accountRouter(deps: { db: Database; identity: IdentityProvider }): Router {
  const controller = new AccountController(
    new AccountService(new AccountRepository(deps.db), deps.identity),
  );
  return Router().delete('/account', validate({ body: accountDeleteSchema }), controller.delete);
}
