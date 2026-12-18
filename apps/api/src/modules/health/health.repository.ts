import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import type { Database } from '../../database/client';

export class HealthRepository {
  constructor(private readonly db: Database) {}

  /** Cheap connectivity check: describe one table. */
  async pingDatabase(): Promise<boolean> {
    try {
      await this.db.client.send(new DescribeTableCommand({ TableName: this.db.tables.Users }));
      return true;
    } catch {
      return false;
    }
  }
}
