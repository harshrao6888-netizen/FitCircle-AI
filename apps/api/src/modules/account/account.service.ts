import type { IdentityProvider } from '../../auth/identityProvider';
import type { AccountRepository } from './account.repository';

export class AccountService {
  constructor(
    private readonly repo: AccountRepository,
    private readonly identity: IdentityProvider,
  ) {}

  /**
   * Delete application data first, then the Cognito identity. If the identity step fails the
   * user can still sign in and retry; the reverse order could orphan data with no way to remove it.
   */
  async deleteAccount(userId: string, accessToken: string): Promise<void> {
    await this.repo.deleteAllUserData(userId);
    await this.identity.deleteSelf(accessToken);
  }
}
