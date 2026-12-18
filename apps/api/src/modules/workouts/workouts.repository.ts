import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import type { Database } from '../../database/client';
import type { SessionRecord } from '@fitcircle/shared';
import type { HistoryItem, SessionItem, UserWorkoutState } from './workouts.types';

const isCancelled = (err: unknown) =>
  err instanceof TransactionCanceledException || err instanceof ConditionalCheckFailedException;

/** Users-table condition: the pointer is absent or already points at this session. */
const POINTER_IS_THIS_OR_NONE =
  'attribute_exists(userId) AND (attribute_not_exists(activeSessionId) OR activeSessionId = :sid)';

export class WorkoutsRepository {
  constructor(private readonly db: Database) {}

  private get t() {
    return this.db.tables;
  }

  async getUserState(userId: string): Promise<UserWorkoutState | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.t.Users,
        Key: { userId },
        ProjectionExpression: '#tz, activeSessionId',
        ExpressionAttributeNames: { '#tz': 'timezone' },
        ConsistentRead: true,
      }),
    );
    return res.Item as UserWorkoutState | undefined;
  }

  async get(userId: string, sessionId: string): Promise<SessionItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.t.WorkoutSessions,
        Key: { userId, sessionId },
        ConsistentRead: true,
      }),
    );
    return res.Item as SessionItem | undefined;
  }

  /** Create the session and claim the user's single active slot. False if one is already active. */
  async start(userId: string, session: SessionItem): Promise<boolean> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.t.WorkoutSessions,
                Item: session,
                ConditionExpression: 'attribute_not_exists(sessionId)',
              },
            },
            {
              Update: {
                TableName: this.t.Users,
                Key: { userId },
                UpdateExpression: 'SET activeSessionId = :sid',
                ConditionExpression:
                  'attribute_exists(userId) AND attribute_not_exists(activeSessionId)',
                ExpressionAttributeValues: { ':sid': session.sessionId },
              },
            },
          ],
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Remove a pointer to a session that is no longer in progress (self-repair). */
  async clearActivePointer(userId: string, sessionId: string): Promise<void> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.t.Users,
          Key: { userId },
          UpdateExpression: 'REMOVE activeSessionId',
          ConditionExpression: 'activeSessionId = :sid',
          ExpressionAttributeValues: { ':sid': sessionId },
        }),
      );
    } catch (err) {
      if (!isCancelled(err)) throw err;
    }
  }

  /** Autosave: full replacement guarded by version and status. False on a stale version. */
  async saveInProgress(
    userId: string,
    next: SessionItem,
    expectedVersion: number,
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new PutCommand({
          TableName: this.t.WorkoutSessions,
          Item: { ...next, userId },
          ConditionExpression: '#v = :v AND #s = :ip',
          ExpressionAttributeNames: { '#v': 'version', '#s': 'status' },
          ExpressionAttributeValues: { ':v': expectedVersion, ':ip': 'in_progress' },
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Mark completed, write the history projection and free the active slot, atomically. */
  async complete(
    userId: string,
    next: SessionItem,
    expectedVersion: number,
    history: HistoryItem[],
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.t.WorkoutSessions,
                Item: { ...next, userId },
                ConditionExpression: '#v = :v AND #s = :ip',
                ExpressionAttributeNames: { '#v': 'version', '#s': 'status' },
                ExpressionAttributeValues: { ':v': expectedVersion, ':ip': 'in_progress' },
              },
            },
            ...history.map((h) => ({ Put: { TableName: this.t.ExerciseHistory, Item: h } })),
            {
              Update: {
                TableName: this.t.Users,
                Key: { userId },
                UpdateExpression: 'REMOVE activeSessionId',
                ConditionExpression: POINTER_IS_THIS_OR_NONE,
                ExpressionAttributeValues: { ':sid': next.sessionId },
              },
            },
          ],
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Edit a completed session: replace it and its history items in one transaction. */
  async replaceCompleted(
    userId: string,
    next: SessionItem,
    expectedVersion: number,
    history: HistoryItem[],
    staleHistoryKeys: string[],
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.t.WorkoutSessions,
                Item: { ...next, userId },
                ConditionExpression: '#v = :v AND #s = :done',
                ExpressionAttributeNames: { '#v': 'version', '#s': 'status' },
                ExpressionAttributeValues: { ':v': expectedVersion, ':done': 'completed' },
              },
            },
            ...history.map((h) => ({ Put: { TableName: this.t.ExerciseHistory, Item: h } })),
            ...staleHistoryKeys.map((historyKey) => ({
              Delete: { TableName: this.t.ExerciseHistory, Key: { userId, historyKey } },
            })),
          ],
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  async discard(userId: string, sessionId: string, now: string): Promise<boolean> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: this.t.WorkoutSessions,
                Key: { userId, sessionId },
                UpdateExpression:
                  'SET #s = :d, discardedAt = :now, updatedAt = :now, #v = #v + :one',
                ConditionExpression: '#s = :ip',
                ExpressionAttributeNames: { '#s': 'status', '#v': 'version' },
                ExpressionAttributeValues: {
                  ':d': 'discarded',
                  ':ip': 'in_progress',
                  ':now': now,
                  ':one': 1,
                },
              },
            },
            {
              Update: {
                TableName: this.t.Users,
                Key: { userId },
                UpdateExpression: 'REMOVE activeSessionId',
                ConditionExpression: POINTER_IS_THIS_OR_NONE,
                ExpressionAttributeValues: { ':sid': sessionId },
              },
            },
          ],
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Delete a finished session and its history items. */
  async delete(userId: string, sessionId: string, historyKeys: string[]): Promise<boolean> {
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Delete: {
                TableName: this.t.WorkoutSessions,
                Key: { userId, sessionId },
                ConditionExpression: 'attribute_exists(sessionId) AND #s <> :ip',
                ExpressionAttributeNames: { '#s': 'status' },
                ExpressionAttributeValues: { ':ip': 'in_progress' },
              },
            },
            ...historyKeys.map((historyKey) => ({
              Delete: { TableName: this.t.ExerciseHistory, Key: { userId, historyKey } },
            })),
          ],
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Most recent completed performance of an exercise (AP13). */
  async latestHistory(userId: string, exerciseId: string): Promise<HistoryItem | undefined> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.t.ExerciseHistory,
        KeyConditionExpression: 'userId = :u AND begins_with(historyKey, :p)',
        ExpressionAttributeValues: { ':u': userId, ':p': `${exerciseId}#` },
        ScanIndexForward: false,
        Limit: 1,
      }),
    );
    return res.Items?.[0] as HistoryItem | undefined;
  }

  /** Store derived results (session records) unless the workout changed meanwhile. */
  async setDerived(
    userId: string,
    session: { sessionId: string; version: number },
    newPrs: SessionRecord[],
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.t.WorkoutSessions,
          Key: { userId, sessionId: session.sessionId },
          UpdateExpression: 'SET summary.newPrs = :p, derivedState = :ok',
          ConditionExpression: '#s = :done AND #v = :v',
          ExpressionAttributeNames: { '#s': 'status', '#v': 'version' },
          ExpressionAttributeValues: {
            ':p': newPrs,
            ':ok': 'ok',
            ':done': 'completed',
            ':v': session.version,
          },
        }),
      );
      return true;
    } catch (err) {
      if (isCancelled(err)) return false;
      throw err;
    }
  }

  /** Completed workouts, newest first, within UTC completion bounds (AP17, sparse GSI1). */
  async listCompleted(
    userId: string,
    bounds: { start: string; end: string },
    limit: number,
    startKey?: Record<string, unknown>,
  ): Promise<{ items: SessionItem[]; lastKey?: Record<string, unknown> }> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.t.WorkoutSessions,
        IndexName: 'GSI1',
        KeyConditionExpression: 'userId = :u AND completedAt BETWEEN :a AND :b',
        ExpressionAttributeValues: { ':u': userId, ':a': bounds.start, ':b': bounds.end },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: startKey,
      }),
    );
    return { items: (res.Items ?? []) as SessionItem[], lastKey: res.LastEvaluatedKey };
  }
}
