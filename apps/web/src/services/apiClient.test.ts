import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './apiClient';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('apiClient', () => {
  it('returns the success envelope and sends the bearer token', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(200, { data: { ok: true } }));
    const client = createApiClient({
      baseUrl: 'http://api',
      getToken: async () => 'tok',
      fetchImpl,
    });
    await expect(client.get('/x')).resolves.toEqual({ data: { ok: true } });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://api/x');
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('throws ApiError with the server error code', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        json(409, { error: { code: 'VERSION_CONFLICT', message: 'Stale', requestId: 'r1' } }),
      );
    const client = createApiClient({ baseUrl: 'http://api', fetchImpl });
    const err = await client.patch('/w/1', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', requestId: 'r1' });
  });

  it('calls onUnauthorized on 401 for authenticated requests', async () => {
    const onUnauthorized = vi.fn();
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(json(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } }));
    const client = createApiClient({
      baseUrl: 'http://api',
      getToken: async () => 'tok',
      onUnauthorized,
      fetchImpl,
    });
    await expect(client.get('/x')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('maps network failures to NETWORK_ERROR', async () => {
    const client = createApiClient({
      baseUrl: 'http://api',
      fetchImpl: vi.fn().mockRejectedValue(new TypeError()),
    });
    await expect(client.get('/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});
