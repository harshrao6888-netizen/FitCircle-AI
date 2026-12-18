import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/errors';

/** Global per-IP limiter (in-memory; the MVP runs a single instance). */
export function createGlobalRateLimiter(options: { windowMs?: number; limit?: number } = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    limit: options.limit ?? 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError('RATE_LIMITED', 429, 'Too many requests, please slow down')),
  });
}

/** Per-user limiter, mounted after authentication. */
export function createUserRateLimiter(options: { windowMs?: number; limit?: number } = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    limit: options.limit ?? 600,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.auth?.userId ?? 'anonymous'}`,
    handler: (_req, _res, next) =>
      next(new AppError('RATE_LIMITED', 429, 'Too many requests, please slow down')),
  });
}
