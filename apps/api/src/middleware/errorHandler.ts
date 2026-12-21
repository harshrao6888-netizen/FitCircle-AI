import type { ApiErrorBody } from '@fitcircle/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(AppError.notFound('Route'));
};

interface BodyParserError extends Error {
  type?: string;
  status?: number;
}

/** Central error handler: consistent envelope, no stack traces or internals in responses. */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const requestId = typeof req.id === 'string' ? req.id : undefined;
  let status = 500;
  let body: ApiErrorBody['error'] = {
    code: 'INTERNAL',
    message: 'Something went wrong',
    requestId,
  };

  if (err instanceof AppError) {
    status = err.status;
    body = { code: err.code, message: err.message, details: err.details, requestId };
    if (err.headers && !res.headersSent) res.set(err.headers);
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid request',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    };
  } else if ((err as BodyParserError)?.type === 'entity.parse.failed') {
    status = 400;
    body = { code: 'VALIDATION_ERROR', message: 'Malformed JSON body', requestId };
  } else if ((err as BodyParserError)?.type === 'entity.too.large') {
    status = 413;
    body = { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large', requestId };
  }

  if (status >= 500) {
    req.log?.error({ err }, 'Unhandled error');
  }
  if (res.headersSent) return;
  res.status(status).json({ error: body } satisfies ApiErrorBody);
};
