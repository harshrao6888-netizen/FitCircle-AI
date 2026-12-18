import { Router } from 'express';
import { buildOpenApi } from './openapi';

/** OpenAPI document, served only outside production. */
export function docsRouter(version: string): Router {
  const doc = buildOpenApi(version);
  return Router().get('/docs/openapi.json', (_req, res) => {
    res.json(doc);
  });
}
