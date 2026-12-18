import type { HealthStatus } from '@fitcircle/shared';
import type { HealthRepository } from './health.repository';

export class HealthService {
  constructor(
    private readonly repo: HealthRepository,
    private readonly version: string,
  ) {}

  async getHealth(deep: boolean): Promise<HealthStatus> {
    const base = { version: this.version, uptimeSec: Math.round(process.uptime()) };
    if (!deep) return { status: 'ok', ...base };
    const dbOk = await this.repo.pingDatabase();
    return {
      status: dbOk ? 'ok' : 'degraded',
      ...base,
      checks: { database: dbOk ? 'ok' : 'error' },
    };
  }
}
