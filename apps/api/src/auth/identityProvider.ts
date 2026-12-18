import {
  CognitoIdentityProviderClient,
  DeleteUserCommand,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';

export interface IdentityProvider {
  /** Delete the signed-in user's identity. Idempotent: an already-deleted user is not an error. */
  deleteSelf(accessToken: string): Promise<void>;
}

/**
 * Uses Cognito DeleteUser, authorised by the user's own access token. It needs no IAM
 * permission, so account deletion works the same locally and on EC2.
 */
export function cognitoIdentityProvider(region: string): IdentityProvider {
  const client = new CognitoIdentityProviderClient({ region });
  return {
    async deleteSelf(accessToken) {
      try {
        await client.send(new DeleteUserCommand({ AccessToken: accessToken }));
      } catch (err) {
        if (err instanceof UserNotFoundException) return;
        throw err;
      }
    },
  };
}
