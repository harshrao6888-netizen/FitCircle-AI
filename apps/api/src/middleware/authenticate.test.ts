import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { OTHER_KEY, signAccessToken, testVerifier } from '../test/jwt';
import { testConfig } from '../test/helpers';
import { authenticate } from './authenticate';
import { errorHandler } from './errorHandler';

const config = testConfig();
const app = express();
app.get('/me', authenticate(testVerifier(config.cognito)), (req, res) =>
  res.json({ userId: req.auth?.userId }),
);
app.use(errorHandler);

const call = (auth?: string) => {
  const r = request(app).get('/me');
  return auth === undefined ? r : r.set('Authorization', auth);
};
const sign = (claims: Record<string, unknown> = {}, key?: typeof OTHER_KEY) =>
  signAccessToken(config.cognito, 'user-a', { claims, key });

describe('authenticate middleware', () => {
  it('accepts a valid access token and derives the user from `sub`', async () => {
    const res = await call(`Bearer ${sign()}`);
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe('user-a');
  });

  it.each([
    ['missing header', undefined],
    ['wrong scheme', `Basic ${Buffer.from('a:b').toString('base64')}`],
    ['malformed token', 'Bearer not.a-jwt'],
    ['garbage', 'Bearer abc'],
  ])('rejects %s', async (_name, header) => {
    const res = await call(header);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['expired token', { exp: Math.floor(Date.now() / 1000) - 60 }],
    ['wrong issuer', { iss: 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_OtherPool' }],
    ['wrong client', { client_id: 'some-other-client' }],
    ['ID token instead of access token', { token_use: 'id', aud: config.cognito.clientId }],
  ])('rejects %s', async (_name, claims) => {
    const res = await call(`Bearer ${sign(claims)}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({
      code: 'UNAUTHENTICATED',
      message: 'Invalid or expired token',
    });
  });

  it('rejects a token signed by an unknown key', async () => {
    const res = await call(`Bearer ${sign({}, OTHER_KEY)}`);
    expect(res.status).toBe(401);
  });

  it('rejects a token whose payload was tampered with', async () => {
    const [h, p, s] = sign().split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...payload, sub: 'user-b' })).toString('base64url');
    const res = await call(`Bearer ${h}.${forged}.${s}`);
    expect(res.status).toBe(401);
  });
});
