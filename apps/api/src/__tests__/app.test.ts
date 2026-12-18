import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { testApp } from '../test/helpers';

describe('app', () => {
  const { app, bearer } = testApp();

  it('serves the health endpoint with the standard envelope and a request ID', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'ok', version: '0.1.0' });
    expect(res.body.data.checks).toBeUndefined();
    expect(res.headers['x-request-id']).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  });

  it('echoes a well-formed incoming request ID and replaces a malformed one', async () => {
    const ok = await request(app).get('/api/v1/health').set('X-Request-Id', 'abc12345-test');
    expect(ok.headers['x-request-id']).toBe('abc12345-test');
    const bad = await request(app).get('/api/v1/health').set('X-Request-Id', '<script>');
    expect(bad.headers['x-request-id']).not.toBe('<script>');
  });

  it('rejects unknown query parameters', async () => {
    const res = await request(app).get('/api/v1/health?foo=bar');
    expect(res.status).toBe(400);
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('allows CORS only for configured origins', async () => {
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const denied = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not reveal API routes to unauthenticated callers', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(401);
  });

  it('returns a 404 envelope for unknown routes to authenticated callers', async () => {
    const res = await request(app).get('/api/v1/nope').set(bearer('user-a'));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
