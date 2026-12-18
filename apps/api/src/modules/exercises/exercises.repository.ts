import {
  BatchGetCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { SYSTEM_OWNER_ID } from '@fitcircle/shared';
import type { Database } from '../../database/client';
import { buildUpdate } from '../../database/update';
import type { ExerciseItem } from './exercises.types';

export class ExercisesRepository {
  constructor(private readonly db: Database) {}

  private async queryOwner(ownerId: string): Promise<ExerciseItem[]> {
    const items: ExerciseItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.db.tables.Exercises,
          KeyConditionExpression: 'ownerId = :o',
          ExpressionAttributeValues: { ':o': ownerId },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as ExerciseItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  listSystem(): Promise<ExerciseItem[]> {
    return this.queryOwner(SYSTEM_OWNER_ID);
  }

  /** The user's custom exercises, including archived ones. */
  listCustom(userId: string): Promise<ExerciseItem[]> {
    return this.queryOwner(userId);
  }

  async get(ownerId: string, exerciseId: string): Promise<ExerciseItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({ TableName: this.db.tables.Exercises, Key: { ownerId, exerciseId } }),
    );
    return res.Item as ExerciseItem | undefined;
  }

  /** Fetch several of the user's custom exercises (unknown IDs are simply absent). */
  async getCustomMany(userId: string, exerciseIds: string[]): Promise<ExerciseItem[]> {
    const unique = [...new Set(exerciseIds)];
    const found: ExerciseItem[] = [];
    for (let i = 0; i < unique.length; i += 100) {
      let keys: Record<string, unknown>[] = unique
        .slice(i, i + 100)
        .map((exerciseId) => ({ ownerId: userId, exerciseId }));
      while (keys.length) {
        const res = await this.db.doc.send(
          new BatchGetCommand({ RequestItems: { [this.db.tables.Exercises]: { Keys: keys } } }),
        );
        found.push(...((res.Responses?.[this.db.tables.Exercises] ?? []) as ExerciseItem[]));
        keys = (res.UnprocessedKeys?.[this.db.tables.Exercises]?.Keys ?? []) as Record<
          string,
          unknown
        >[];
      }
    }
    return found;
  }

  async create(item: ExerciseItem): Promise<void> {
    await this.db.doc.send(
      new PutCommand({
        TableName: this.db.tables.Exercises,
        Item: item,
        ConditionExpression: 'attribute_not_exists(exerciseId)',
      }),
    );
  }

  /** Update one of the user's own exercises. Returns undefined if it doesn't exist. */
  async update(
    userId: string,
    exerciseId: string,
    fields: Record<string, unknown>,
  ): Promise<ExerciseItem> {
    const parts = buildUpdate(fields);
    const res = await this.db.doc.send(
      new UpdateCommand({
        TableName: this.db.tables.Exercises,
        Key: { ownerId: userId, exerciseId },
        ...parts,
        ConditionExpression: 'attribute_exists(exerciseId)',
        ReturnValues: 'ALL_NEW',
      }),
    );
    return res.Attributes as ExerciseItem;
  }

  /** Whether the exercise appears in any completed workout (ExerciseHistory, written from Phase 4). */
  async hasHistory(userId: string, exerciseId: string): Promise<boolean> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.db.tables.ExerciseHistory,
        KeyConditionExpression: 'userId = :u AND begins_with(historyKey, :p)',
        ExpressionAttributeValues: { ':u': userId, ':p': `${exerciseId}#` },
        Limit: 1,
        ProjectionExpression: 'historyKey',
      }),
    );
    return (res.Items?.length ?? 0) > 0;
  }
}
