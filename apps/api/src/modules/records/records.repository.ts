import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { PersonalRecord } from '@fitcircle/shared';
import type { Database } from '../../database/client';
import type { HistoryItem } from '../workouts/workouts.types';

export interface RecordItem extends PersonalRecord {
  userId: string;
}

export class RecordsRepository {
  constructor(private readonly db: Database) {}

  async list(userId: string): Promise<RecordItem[]> {
    const items: RecordItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.db.tables.PersonalRecords,
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as RecordItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  async get(userId: string, exerciseId: string): Promise<RecordItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({ TableName: this.db.tables.PersonalRecords, Key: { userId, exerciseId } }),
    );
    return res.Item as RecordItem | undefined;
  }

  async put(userId: string, item: RecordItem): Promise<void> {
    await this.db.doc.send(
      new PutCommand({ TableName: this.db.tables.PersonalRecords, Item: { ...item, userId } }),
    );
  }

  async delete(userId: string, exerciseId: string): Promise<void> {
    await this.db.doc.send(
      new DeleteCommand({ TableName: this.db.tables.PersonalRecords, Key: { userId, exerciseId } }),
    );
  }

  /** Every history item for an exercise, oldest first (for PR recompute). */
  async allHistory(userId: string, exerciseId: string): Promise<HistoryItem[]> {
    const items: HistoryItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.db.tables.ExerciseHistory,
          KeyConditionExpression: 'userId = :u AND begins_with(historyKey, :p)',
          ExpressionAttributeValues: { ':u': userId, ':p': `${exerciseId}#` },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as HistoryItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  /** A page of an exercise's history, newest first, within UTC completion bounds (AP18). */
  async historyPage(
    userId: string,
    exerciseId: string,
    bounds: { start: string; end: string },
    limit: number,
    startKey?: Record<string, unknown>,
  ): Promise<{ items: HistoryItem[]; lastKey?: Record<string, unknown> }> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.db.tables.ExerciseHistory,
        KeyConditionExpression: 'userId = :u AND historyKey BETWEEN :a AND :b',
        ExpressionAttributeValues: {
          ':u': userId,
          ':a': `${exerciseId}#${bounds.start}`,
          ':b': `${exerciseId}#${bounds.end}~`,
        },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: startKey,
      }),
    );
    return { items: (res.Items ?? []) as HistoryItem[], lastKey: res.LastEvaluatedKey };
  }
}
