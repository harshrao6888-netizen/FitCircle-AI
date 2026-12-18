import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../database/client';
import { AppError } from '../../utils/errors';
import { fromStoredRoutine, type RoutineItem, type ScheduleRelease } from './routines.types';

export class RoutinesRepository {
  constructor(private readonly db: Database) {}

  /** All of the user's routines (bounded: at most 50 active plus archived). */
  async list(userId: string): Promise<RoutineItem[]> {
    const items: RoutineItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.db.tables.WorkoutRoutines,
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...(res.Items ?? []).map(fromStoredRoutine));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  async get(userId: string, routineId: string): Promise<RoutineItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.db.tables.WorkoutRoutines,
        Key: { userId, routineId },
        ConsistentRead: true,
      }),
    );
    return res.Item ? fromStoredRoutine(res.Item) : undefined;
  }

  async isExerciseInActiveRoutine(userId: string, exerciseId: string): Promise<boolean> {
    const routines = await this.list(userId);
    return routines.some(
      (r) => r.status === 'active' && r.exercises.some((e) => e.exerciseId === exerciseId),
    );
  }

  /**
   * Write the routine (create, or replace when `expectedVersion` matches) and remove the
   * reassigned weekdays from other routines, all in one transaction.
   */
  async save(
    item: RoutineItem,
    expectedVersion: number | null,
    releases: ScheduleRelease[],
    now: string,
  ) {
    const table = this.db.tables.WorkoutRoutines;
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: table,
                Item: item,
                ...(expectedVersion === null
                  ? { ConditionExpression: 'attribute_not_exists(routineId)' }
                  : {
                      ConditionExpression: '#v = :expected AND #s = :active',
                      ExpressionAttributeNames: { '#v': 'version', '#s': 'status' },
                      ExpressionAttributeValues: {
                        ':expected': expectedVersion,
                        ':active': 'active',
                      },
                    }),
              },
            },
            ...releases.map((r) => ({
              Update: {
                TableName: table,
                Key: { userId: item.userId, routineId: r.routineId },
                UpdateExpression: 'SET scheduledDays = :days, updatedAt = :now, #v = #v + :one',
                ConditionExpression: '#v = :v',
                ExpressionAttributeNames: { '#v': 'version' },
                ExpressionAttributeValues: {
                  ':days': r.scheduledDays,
                  ':now': now,
                  ':one': 1,
                  ':v': r.version,
                },
              },
            })),
          ],
        }),
      );
    } catch (err) {
      if (err instanceof TransactionCanceledException) {
        const targetFailed = err.CancellationReasons?.[0]?.Code === 'ConditionalCheckFailed';
        throw targetFailed && expectedVersion !== null
          ? new AppError(
              'VERSION_CONFLICT',
              409,
              'This routine was changed elsewhere. Reload and try again.',
            )
          : new AppError(
              'CONFLICT',
              409,
              'Your schedule changed in the meantime. Please try again.',
            );
      }
      throw err;
    }
  }

  async archive(userId: string, routineId: string, now: string): Promise<void> {
    await this.db.doc.send(
      new UpdateCommand({
        TableName: this.db.tables.WorkoutRoutines,
        Key: { userId, routineId },
        UpdateExpression:
          'SET #s = :archived, scheduledDays = :none, updatedAt = :now, #v = #v + :one',
        ConditionExpression: 'attribute_exists(routineId)',
        ExpressionAttributeNames: { '#s': 'status', '#v': 'version' },
        ExpressionAttributeValues: { ':archived': 'archived', ':none': [], ':now': now, ':one': 1 },
      }),
    );
  }
}
