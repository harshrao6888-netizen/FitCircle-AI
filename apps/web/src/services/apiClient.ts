import type { ApiErrorBody, ApiSuccess, ErrorCode } from '@fitcircle/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode | 'NETWORK_ERROR',
    message: string,
    public readonly details?: ApiErrorBody['error']['details'],
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type TokenProvider = () => Promise<string | undefined>;

export interface ApiClientOptions {
  baseUrl: string;
  /** Supplies the Cognito access token (wired up in Phase 2). */
  getToken?: TokenProvider;
  /** Called when an authenticated request gets 401 (expired/revoked session). */
  onUnauthorized?: () => void | Promise<void>;
  fetchImpl?: typeof fetch;
}

export function createApiClient({
  baseUrl,
  getToken,
  onUnauthorized,
  fetchImpl = fetch,
}: ApiClientOptions) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<ApiSuccess<T>> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = await getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Check your connection.');
    }

    if (res.status === 204) return { data: undefined as T };
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401 && token) await onUnauthorized?.();
      const err = (json as ApiErrorBody | null)?.error;
      throw new ApiError(
        res.status,
        err?.code ?? 'INTERNAL',
        err?.message ?? `Request failed (${res.status})`,
        err?.details,
        err?.requestId,
      );
    }
    return json as ApiSuccess<T>;
  }

  return {
    request,
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
    delete: <T>(path: string) => request<T>('DELETE', path),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
