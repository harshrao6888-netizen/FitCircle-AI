import type { ApiErrorDetail, ErrorCode } from '@fitcircle/shared';

/** Expected, client-safe error. Anything else is treated as an internal error. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: ApiErrorDetail[],
    /** Extra response headers, e.g. Retry-After. */
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static notFound(what = 'Resource') {
    return new AppError('NOT_FOUND', 404, `${what} not found`);
  }
}
