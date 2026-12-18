import { GetCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../database/client';
import { buildUpdate, rethrowTransactionConflict } from '../../database/update';
import type { GoalItem, UserItem } from './profile.types';

export class ProfileRepository {
  constructor(private readonly db: Database) {}

  async get(userId: string): Promise<UserItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({ TableName: this.db.tables.Users, Key: { userId }, ConsistentRead: true }),
    );
    return res.Item as UserItem | undefined;
  }

  /** Onboarding: create the profile and its first goal atomically. */
  async createWithGoal(userId: string, user: UserItem, goal: GoalItem): Promise<void> {
    if (user.userId !== userId || goal.userId !== userId) throw new Error('userId mismatch');
    try {
      await this.db.doc.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.db.tables.Users,
                Item: user,
                ConditionExpression: 'attribute_not_exists(userId)',
              },
            },
            {
              Put: {
                TableName: this.db.tables.FitnessGoals,
                Item: goal,
                ConditionExpression: 'attribute_not_exists(goalId)',
              },
            },
          ],
        }),
      );
    } catch (err) {
      rethrowTransactionConflict(err, 'Profile already exists');
    }
  }

  /** Update profile fields (null removes). Fails if the profile does not exist. */
  async update(userId: string, fields: Record<string, unknown>): Promise<UserItem> {
    const parts = buildUpdate(fields);
    const res = await this.db.doc.send(
      new UpdateCommand({
        TableName: this.db.tables.Users,
        Key: { userId },
        ...parts,
        UpdateExpression: `${parts.UpdateExpression} ADD #version :one`,
        ExpressionAttributeNames: { ...parts.ExpressionAttributeNames, '#version': 'version' },
        ExpressionAttributeValues: { ...parts.ExpressionAttributeValues, ':one': 1 },
        ConditionExpression: 'attribute_exists(userId)',
        ReturnValues: 'ALL_NEW',
      }),
    );
    return res.Attributes as UserItem;
  }
}
