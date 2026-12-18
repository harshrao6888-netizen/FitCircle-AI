import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { testApp } from '../../test/helpers';
import { buildOpenApi, ROUTES } from './openapi';

/** Every mounted /api/v1 route, read from Express's router stack. */
function mountedRoutes(app: ReturnType<typeof testApp>['app']): string[] {
  const out: string[] = [];
  const walk = (stack: unknown[]) => {
    for (const layer of stack as {
      route?: { path: string; methods: Record<string, boolean> };
      handle?: { stack?: unknown[] };
    }[]) {
      if (layer.route) {
        for (const m of Object.keys(layer.route.methods))
          out.push(`${m} ${layer.route.path.replace(/:(\w+)/g, '{$1}')}`);
      } else if (layer.handle?.stack) walk(layer.handle.stack);
    }
  };
  walk((app as unknown as { router: { stack: unknown[] } }).router.stack);
  return out.filter((r) => !r.includes('/docs/'));
}

describe('OpenAPI document', () => {
  it('documents exactly the mounted routes', () => {
    const { app } = testApp();
    const documented = ROUTES.map((r) => `${r.method} ${r.path}`).sort();
    expect(documented).toEqual(mountedRoutes(app).sort());
  });

  it('builds a valid-looking 3.1 document with request schemas', () => {
    const doc = buildOpenApi('test');
    expect(doc.openapi).toBe('3.1.0');
    const post = doc.paths['/routines']!.post as {
      requestBody: { content: { 'application/json': { schema: { properties: object } } } };
    };
    expect(Object.keys(post.requestBody.content['application/json'].schema.properties)).toContain(
      'exercises',
    );
  });

  it('is served outside production (app.ts skips it when NODE_ENV=production)', async () => {
    const dev = await request(testApp().app).get('/api/v1/docs/openapi.json');
    expect(dev.status).toBe(200);
    expect(dev.body.info.title).toBe('FitCircle AI API');
  });
});
