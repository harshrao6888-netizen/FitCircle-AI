import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Database } from '../../../database/client';
import type { ConversationItem } from '../ai.types';

const ignoreMissing = (err: unknown) => {
  if (err instanceof ConditionalCheckFailedException) return false;
  throw err;
};

/** AIConversations: partitioned by userId, so every access is scoped to the caller. */
export class ConversationRepository {
  constructor(private readonly db: Database) {}

  private get table() {
    return this.db.tables.AIConversations;
  }

  async create(userId: string, item: ConversationItem): Promise<void> {
    await this.db.doc.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...item, userId },
        ConditionExpression: 'attribute_not_exists(conversationId)',
      }),
    );
  }

  async get(userId: string, conversationId: string): Promise<ConversationItem | undefined> {
    const res = await this.db.doc.send(
      new GetCommand({
        TableName: this.table,
        Key: { userId, conversationId },
        ConsistentRead: true,
      }),
    );
    return res.Item as ConversationItem | undefined;
  }

  /** Newest first (ULID order, AP26). */
  async list(
    userId: string,
    limit: number,
    startKey?: Record<string, unknown>,
  ): Promise<{ items: ConversationItem[]; lastKey?: Record<string, unknown> }> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': userId },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: startKey,
      }),
    );
    return { items: (res.Items ?? []) as ConversationItem[], lastKey: res.LastEvaluatedKey };
  }

  /** Count new messages and move lastMessageAt. False if the conversation was deleted meanwhile. */
  async recordMessages(
    userId: string,
    conversationId: string,
    added: number,
    at: string,
    title?: string,
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId, conversationId },
          UpdateExpression: `SET messageCount = messageCount + :n, lastMessageAt = :at, updatedAt = :at${
            title ? ', title = :t, titled = :true' : ''
          }`,
          ConditionExpression: 'attribute_exists(conversationId)',
          ExpressionAttributeValues: {
            ':n': added,
            ':at': at,
            ...(title ? { ':t': title, ':true': true } : {}),
          },
        }),
      );
      return true;
    } catch (err) {
      return ignoreMissing(err);
    }
  }

  async setSummary(
    userId: string,
    conversationId: string,
    summary: string,
    throughMessageId: string,
  ): Promise<boolean> {
    try {
      await this.db.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { userId, conversationId },
          UpdateExpression: 'SET summary = :s, summarizedThroughMessageId = :m',
          ConditionExpression: 'attribute_exists(conversationId)',
          ExpressionAttributeValues: { ':s': summary, ':m': throughMessageId },
        }),
      );
      return true;
    } catch (err) {
      return ignoreMissing(err);
    }
  }

  async delete(userId: string, conversationId: string): Promise<boolean> {
    try {
      await this.db.doc.send(
        new DeleteCommand({
          TableName: this.table,
          Key: { userId, conversationId },
          ConditionExpression: 'attribute_exists(conversationId)',
        }),
      );
      return true;
    } catch (err) {
      return ignoreMissing(err);
    }
  }
}
