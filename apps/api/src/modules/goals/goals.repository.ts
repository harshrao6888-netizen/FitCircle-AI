import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../database/client';
import { buildUpdate, rethrowTransactionConflict } from '../../database/update';
import type { GoalItem } from '../profile/profile.types';

export class GoalsRepository {
  constructor(private readonly db: Database) {}

  /** All goals for the user, newest first (goal IDs are ULIDs). */
  async list(userId: string): Promise<GoalItem[]> {
    const items: GoalItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.db.tables.FitnessGoals,
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ScanIndexForward: false,
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as GoalItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  async get(userId: string, goalId: string): Promise<GoalItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.db.tables.FitnessGoals,
        Key: { userId, goalId },
        ConsistentRead: true,
      }),
    );
    return res.Item as GoalItem | undefined;
  }

  /** Supersede the current goal, add the new one and update the profile mirror atomically. */
  async replaceActiveGoal(userId: string, previousGoalId: string, goal: GoalItem): Promise<void> {
    const now = goal.createdAt;
    const userUpdate = buildUpdate({
      currentGoalId: goal.goalId,
      currentGoalType: goal.goalType,
      targetWeightKg: goal.targetWeightKg ?? null,
      updatedAt: now,
    });
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: this.db.tables.FitnessGoals,
                Key: { userId, goalId: previousGoalId },
                UpdateExpression: 'SET #s = :superseded, endedAt = :now, updatedAt = :now',
                ConditionExpression: '#s = :active',
                ExpressionAttributeNames: { '#s': 'status' },
                ExpressionAttributeValues: {
                  ':superseded': 'superseded',
                  ':active': 'active',
                  ':now': now,
                },
              },
            },
            {
              Put: {
                TableName: this.db.tables.FitnessGoals,
                Item: { ...goal, userId },
                ConditionExpression: 'attribute_not_exists(goalId)',
              },
            },
            {
              Update: {
                TableName: this.db.tables.Users,
                Key: { userId },
                ...userUpdate,
                ConditionExpression: '#cg = :prev',
                ExpressionAttributeNames: {
                  ...userUpdate.ExpressionAttributeNames,
                  '#cg': 'currentGoalId',
                },
                ExpressionAttributeValues: {
                  ...userUpdate.ExpressionAttributeValues,
                  ':prev': previousGoalId,
                },
              },
            },
          ],
        }),
      );
    } catch (err) {
      rethrowTransactionConflict(err, 'Your goal changed in the meantime, please retry');
    }
  }

  /** Update the active goal's target weight and its profile mirror (null clears it). */
  async updateActiveTarget(
    userId: string,
    goalId: string,
    targetWeightKg: number | null,
    now: string,
  ) {
    const fields = { targetWeightKg, updatedAt: now };
    const goalUpdate = buildUpdate(fields);
    const userUpdate = buildUpdate(fields);
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: this.db.tables.FitnessGoals,
                Key: { userId, goalId },
                ...goalUpdate,
                ConditionExpression: '#s = :active',
                ExpressionAttributeNames: {
                  ...goalUpdate.ExpressionAttributeNames,
                  '#s': 'status',
                },
                ExpressionAttributeValues: {
                  ...goalUpdate.ExpressionAttributeValues,
                  ':active': 'active',
                },
              },
            },
            {
              Update: {
                TableName: this.db.tables.Users,
                Key: { userId },
                ...userUpdate,
                ConditionExpression: '#cg = :g',
                ExpressionAttributeNames: {
                  ...userUpdate.ExpressionAttributeNames,
                  '#cg': 'currentGoalId',
                },
                ExpressionAttributeValues: {
                  ...userUpdate.ExpressionAttributeValues,
                  ':g': goalId,
                },
              },
            },
          ],
        }),
      );
    } catch (err) {
      rethrowTransactionConflict(err, 'Your goal changed in the meantime, please retry');
    }
  }
}
