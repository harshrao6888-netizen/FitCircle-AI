import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../database/client';
import { buildUpdate } from '../../database/update';
import type { ProgressItem, UserWeights } from './progress.types';

export type CreateResult = 'ok' | 'exists' | 'stale';

/** `date` is a DynamoDB reserved word, so it is always aliased as #d. */
export class ProgressRepository {
  constructor(private readonly db: Database) {}

  private get t() {
    return this.db.tables;
  }

  async getUserWeights(userId: string): Promise<UserWeights | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.t.Users,
        Key: { userId },
        ProjectionExpression:
          '#tz, startingWeightKg, startingWeightDate, currentWeightKg, currentWeightDate, targetWeightKg',
        ExpressionAttributeNames: { '#tz': 'timezone' },
        ConsistentRead: true,
      }),
    );
    return res.Item as UserWeights | undefined;
  }

  async list(userId: string, to: string, from?: string): Promise<ProgressItem[]> {
    const items: ProgressItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.t.ProgressLogs,
          KeyConditionExpression: from
            ? 'userId = :u AND #d BETWEEN :f AND :t'
            : 'userId = :u AND #d <= :t',
          ExpressionAttributeNames: { '#d': 'date' },
          ExpressionAttributeValues: { ':u': userId, ':t': to, ...(from ? { ':f': from } : {}) },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as ProgressItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  async get(userId: string, date: string): Promise<ProgressItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.t.ProgressLogs,
        Key: { userId, date },
        ConsistentRead: true,
      }),
    );
    return res.Item as ProgressItem | undefined;
  }

  async latest(userId: string): Promise<ProgressItem | undefined> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.t.ProgressLogs,
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': userId },
        ScanIndexForward: false,
        Limit: 1,
      }),
    );
    return res.Items?.[0] as ProgressItem | undefined;
  }

  private currentWeightUpdate(
    userId: string,
    weightKg: number,
    date: string,
    condition: string,
    now: string,
  ) {
    return {
      Update: {
        TableName: this.t.Users,
        Key: { userId },
        UpdateExpression: 'SET currentWeightKg = :w, currentWeightDate = :d, updatedAt = :now',
        ConditionExpression: condition,
        ExpressionAttributeValues: { ':w': weightKg, ':d': date, ':now': now },
      },
    };
  }

  /** Add an entry; when it is the newest, also make it the current weight (AP24). */
  async create(userId: string, item: ProgressItem, makeCurrent: boolean): Promise<CreateResult> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.t.ProgressLogs,
                Item: { ...item, userId },
                ConditionExpression: 'attribute_not_exists(#d)',
                ExpressionAttributeNames: { '#d': 'date' },
              },
            },
            ...(makeCurrent
              ? [
                  this.currentWeightUpdate(
                    userId,
                    item.weightKg,
                    item.date,
                    'currentWeightDate <= :d',
                    item.updatedAt,
                  ),
                ]
              : []),
          ],
        }),
      );
      return 'ok';
    } catch (err) {
      if (err instanceof TransactionCanceledException)
        return err.CancellationReasons?.[0]?.Code === 'ConditionalCheckFailed' ? 'exists' : 'stale';
      throw err;
    }
  }

  /** Update an entry; if it holds the current weight, keep Users in step. False if missing. */
  async update(
    userId: string,
    date: string,
    fields: Record<string, unknown>,
    currentWeightKg: number | undefined,
    now: string,
  ): Promise<boolean> {
    const u = buildUpdate(fields);
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: this.t.ProgressLogs,
                Key: { userId, date },
                UpdateExpression: u.UpdateExpression,
                ConditionExpression: 'attribute_exists(#pk)',
                ExpressionAttributeNames: { ...u.ExpressionAttributeNames, '#pk': 'userId' },
                ...(Object.keys(u.ExpressionAttributeValues).length
                  ? { ExpressionAttributeValues: u.ExpressionAttributeValues }
                  : {}),
              },
            },
            ...(currentWeightKg !== undefined
              ? [
                  this.currentWeightUpdate(
                    userId,
                    currentWeightKg,
                    date,
                    'currentWeightDate = :d',
                    now,
                  ),
                ]
              : []),
          ],
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof TransactionCanceledException) return false;
      throw err;
    }
  }

  async delete(userId: string, date: string): Promise<boolean> {
    try {
      await this.db.doc.send(
        new DeleteCommand({
          TableName: this.t.ProgressLogs,
          Key: { userId, date },
          ConditionExpression: 'attribute_exists(#pk)',
          ExpressionAttributeNames: { '#pk': 'userId' },
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) return false;
      throw err;
    }
  }

  /** Move the current weight, only if it still points at `expectedDate`. */
  async setCurrent(
    userId: string,
    weightKg: number,
    date: string,
    expectedDate: string,
    now: string,
  ) {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.t.Users,
          Key: { userId },
          UpdateExpression: 'SET currentWeightKg = :w, currentWeightDate = :d, updatedAt = :now',
          ConditionExpression: 'currentWeightDate = :e',
          ExpressionAttributeValues: {
            ':w': weightKg,
            ':d': date,
            ':e': expectedDate,
            ':now': now,
          },
        }),
      );
    } catch (err) {
      if (!(err instanceof ConditionalCheckFailedException)) throw err;
    }
  }
}
