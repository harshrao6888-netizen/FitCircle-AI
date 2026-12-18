import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { Config } from '../config/env';

export interface VerifiedToken {
  sub: string;
  username: string;
}

export interface TokenVerifier {
  /** Resolves for a valid Cognito access token; rejects otherwise. */
  verify(token: string): Promise<VerifiedToken>;
}

export type CognitoAccessVerifier = ReturnType<typeof createRawCognitoVerifier>;

export function createRawCognitoVerifier(cognito: Config['cognito']) {
  // Checks signature (JWKS), issuer, expiry, token_use = access and client_id.
  return CognitoJwtVerifier.create({
    userPoolId: cognito.userPoolId,
    tokenUse: 'access',
    clientId: cognito.clientId,
  });
}

export function cognitoTokenVerifier(raw: CognitoAccessVerifier): TokenVerifier {
  return {
    async verify(token) {
      const payload = await raw.verify(token);
      return { sub: payload.sub, username: payload.username };
    },
  };
}

/** Cognito's region is encoded in the pool ID (e.g. ap-southeast-2_AbC123) and may differ from AWS_REGION. */
export function cognitoRegion(userPoolId: string): string {
  return userPoolId.split('_')[0]!;
}
