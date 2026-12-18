import type { RequestHandler } from 'express';
import type { TokenVerifier } from '../auth/tokenVerifier';
import { AppError } from '../utils/errors';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/**
 * Verifies the Cognito access token and sets `req.auth`. The user ID used for all data access
 * comes only from here, never from the request body, query or path.
 */
export function authenticate(verifier: TokenVerifier): RequestHandler {
  return async (req, _res, next) => {
    const match = BEARER.exec(req.headers.authorization ?? '');
    if (!match) return next(new AppError('UNAUTHENTICATED', 401, 'Authentication required'));
    const token = match[1]!;
    try {
      const { sub, username } = await verifier.verify(token);
      req.auth = { userId: sub, username, accessToken: token };
      next();
    } catch (err) {
      req.log?.debug({ reason: (err as Error)?.name }, 'Token rejected');
      next(new AppError('UNAUTHENTICATED', 401, 'Invalid or expired token'));
    }
  };
}

/** For handlers mounted behind `authenticate`. */
export function requireAuth(req: Express.Request) {
  if (!req.auth) throw new AppError('UNAUTHENTICATED', 401, 'Authentication required');
  return req.auth;
}
