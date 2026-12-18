import type { ErrorCode } from '../constants/api';

export interface PageMeta {
  nextCursor?: string;
}

export interface ApiSuccess<T, M = PageMeta> {
  data: T;
  meta?: M;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSec: number;
  checks?: { database: 'ok' | 'error' };
}
