import type { Request, Response } from 'express';
import type { HealthQuery } from './health.schemas';
import type { HealthService } from './health.service';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export class HealthController {
  constructor(private readonly service: HealthService) {}

  get = async (req: Request, res: Response) => {
    const query = req.valid?.query as HealthQuery;
    // Deep checks touch the database, so only allow them from inside the host/container.
    const deep = query.deep === '1' && LOOPBACK.has(req.socket.remoteAddress ?? '');
    const health = await this.service.getHealth(deep);
    res.status(health.status === 'ok' ? 200 : 503).json({ data: health });
  };
}
