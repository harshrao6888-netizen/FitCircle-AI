import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../utils/errors';
import { errorHandler, notFoundHandler } from './errorHandler';
import { validate } from './validate';

function appWith(route: express.RequestHandler | express.RequestHandler[]) {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/t', route);
  app.get('/t', route);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps AppError to its status and code', async () => {
    const res = await request(
      appWith(() => {
        throw new AppError('CONFLICT', 409, 'Already exists');
      }),
    ).get('/t');
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'CONFLICT', message: 'Already exists' });
  });

  it('hides internal error details and stack traces', async () => {
    const res = await request(
      appWith(() => {
        throw new Error('db password is hunter2');
      }),
    ).get('/t');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('returns validation details for Zod failures', async () => {
    const schema = z.object({ reps: z.number().int().min(0) }).strict();
    const res = await request(appWith([validate({ body: schema }), (_q, r) => r.json({})]))
      .post('/t')
      .send({ reps: -1, userId: 'evil' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  it('handles malformed JSON and oversized bodies', async () => {
    const app = appWith((_q, r) => r.json({}));
    const bad = await request(app).post('/t').set('Content-Type', 'application/json').send('{"a":');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const big = await request(app)
      .post('/t')
      .send({ x: 'a'.repeat(2000) });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns 404 envelope for unknown routes', async () => {
    const res = await request(appWith((_q, r) => r.json({}))).get('/missing');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
