import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import {
  cognitoTokenVerifier,
  createRawCognitoVerifier,
  type TokenVerifier,
} from '../auth/tokenVerifier';
import type { Config } from '../config/env';

/** Locally generated signing key standing in for Cognito's JWKS in tests. */
function makeKey(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
  return { privateKey, jwk, kid };
}

export const TEST_KEY = makeKey('test-key-1');
export const OTHER_KEY = makeKey('other-key');

export interface SignOptions {
  key?: { privateKey: KeyObject; kid: string };
  claims?: Record<string, unknown>;
}

export function issuerFor(cognito: Config['cognito']) {
  const region = cognito.userPoolId.split('_')[0];
  return `https://cognito-idp.${region}.amazonaws.com/${cognito.userPoolId}`;
}

/** Sign a Cognito-shaped access token. */
export function signAccessToken(
  cognito: Config['cognito'],
  sub: string,
  opts: SignOptions = {},
): string {
  const key = opts.key ?? TEST_KEY;
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', kid: key.kid, typ: 'JWT' };
  const payload = {
    sub,
    username: sub,
    iss: issuerFor(cognito),
    client_id: cognito.clientId,
    token_use: 'access',
    scope: 'aws.cognito.signin.user.admin',
    auth_time: now,
    iat: now,
    exp: now + 3600,
    jti: `jti-${sub}-${now}`,
    ...opts.claims,
  };
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${enc(header)}.${enc(payload)}`;
  const signature = sign('RSA-SHA256', Buffer.from(data), key.privateKey).toString('base64url');
  return `${data}.${signature}`;
}

/** The real aws-jwt-verify Cognito verifier, with the test JWKS pre-cached (no network). */
export function testVerifier(cognito: Config['cognito']): TokenVerifier {
  const raw = createRawCognitoVerifier(cognito);
  raw.cacheJwks({ keys: [TEST_KEY.jwk as never] });
  return cognitoTokenVerifier(raw);
}
