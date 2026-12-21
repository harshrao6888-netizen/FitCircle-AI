import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../../database/client';
import type { TokenUsage } from '../provider/AIProvider';

export interface AiUsage {
  day: string;
  messages: number;
  inputTokens: number;
  outputTokens: number;
}

export interface AiUserState {
  timezone: string;
  aiUsage?: AiUsage;
}

const failed = (err: unknown) => {
  if (err instanceof ConditionalCheckFailedException) return true;
  throw err;
};

/**
 * Daily AI quota on Users.aiUsage (AP29). `day` is a reserved word, so it is aliased as #day.
 * Only aiUsage is written: the profile `version` is untouched, so quota updates never
 * conflict with profile edits.
 */
export class UsageRepository {
  constructor(private readonly db: Database) {}

  private get table() {
    return this.db.tables.Users;
  }

  async get(userId: string): Promise<AiUserState | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.table,
        Key: { userId },
        ProjectionExpression: '#tz, aiUsage',
        ExpressionAttributeNames: { '#tz': 'timezone' },
        ConsistentRead: true,
      }),
    );
    return res.Item as AiUserState | undefined;
  }

  /** Count one message for `today`. Returns the new count, or null when the limit is reached. */
  async consume(userId: string, today: string, limit: number): Promise<number | null> {
    // Same day: increment while under the limit.
    try {
      const res = await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId },
          UpdateExpression: 'SET aiUsage.messages = aiUsage.messages + :one',
          ConditionExpression: 'aiUsage.#day = :today AND aiUsage.messages < :limit',
          ExpressionAttributeNames: { '#day': 'day' },
          ExpressionAttributeValues: { ':one': 1, ':today': today, ':limit': limit },
          ReturnValues: 'UPDATED_NEW',
        }),
      );
      return (res.Attributes as { aiUsage: AiUsage }).aiUsage.messages;
    } catch (err) {
      failed(err);
    }
    // New day (or first use): reset the counter.
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId },
          UpdateExpression: 'SET aiUsage = :fresh',
          ConditionExpression:
            'attribute_exists(userId) AND (attribute_not_exists(aiUsage) OR aiUsage.#day <> :today)',
          ExpressionAttributeNames: { '#day': 'day' },
          ExpressionAttributeValues: {
            ':today': today,
            ':fresh': { day: today, messages: 1, inputTokens: 0, outputTokens: 0 },
          },
        }),
      );
      return 1;
    } catch (err) {
      failed(err);
      return null;
    }
  }

  /** Give a message back (the provider produced nothing). No-op after midnight. */
  async refund(userId: string, today: string): Promise<void> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId },
          UpdateExpression: 'SET aiUsage.messages = aiUsage.messages - :one',
          ConditionExpression: 'aiUsage.#day = :today AND aiUsage.messages > :zero',
          ExpressionAttributeNames: { '#day': 'day' },
          ExpressionAttributeValues: { ':one': 1, ':zero': 0, ':today': today },
        }),
      );
    } catch (err) {
      failed(err);
    }
  }

  /** Token accounting for the day (summaries included; they don't count as messages). */
  async addTokens(userId: string, today: string, usage: TokenUsage): Promise<void> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId },
          UpdateExpression:
            'SET aiUsage.inputTokens = aiUsage.inputTokens + :i, aiUsage.outputTokens = aiUsage.outputTokens + :o',
          ConditionExpression: 'aiUsage.#day = :today',
          ExpressionAttributeNames: { '#day': 'day' },
          ExpressionAttributeValues: {
            ':i': usage.inputTokens,
            ':o': usage.outputTokens,
            ':today': today,
          },
        }),
      );
    } catch (err) {
      failed(err);
    }
  }
}
