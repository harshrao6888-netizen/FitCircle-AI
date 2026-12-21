import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { batchDelete, queryPartitionKeys } from '../../../database/batch';
import type { Database } from '../../../database/client';
import type { MessageItem } from '../ai.types';

/**
 * AIMessages is partitioned by conversationId. Callers verify conversation ownership first
 * (AP27); as defence in depth every read also filters on the stored userId.
 */
export class MessageRepository {
  constructor(private readonly db: Database) {}

  private get table() {
    return this.db.tables.AIMessages;
  }

  async put(userId: string, item: MessageItem): Promise<void> {
    await this.db.doc.send(new PutCommand({ TableName: this.table, Item: { ...item, userId } }));
  }

  /** Newest first, one page. */
  async page(
    userId: string,
    conversationId: string,
    limit: number,
    startKey?: Record<string, unknown>,
  ): Promise<{ items: MessageItem[]; lastKey?: Record<string, unknown> }> {
    const res = await this.db.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'conversationId = :c',
        FilterExpression: 'userId = :u',
        ExpressionAttributeValues: { ':c': conversationId, ':u': userId },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: startKey,
      }),
    );
    return { items: (res.Items ?? []) as MessageItem[], lastKey: res.LastEvaluatedKey };
  }

  /** Messages after `afterId` (exclusive), oldest first. */
  async after(userId: string, conversationId: string, afterId?: string): Promise<MessageItem[]> {
    const items: MessageItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.doc.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: afterId
            ? 'conversationId = :c AND messageId > :m'
            : 'conversationId = :c',
          FilterExpression: 'userId = :u',
          ExpressionAttributeValues: {
            ':c': conversationId,
            ':u': userId,
            ...(afterId ? { ':m': afterId } : {}),
          },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((res.Items ?? []) as MessageItem[]));
      start = res.LastEvaluatedKey;
    } while (start);
    return items;
  }

  async deleteAll(_userId: string, conversationId: string): Promise<void> {
    const keys = await queryPartitionKeys(
      this.db.doc,
      this.table,
      'conversationId',
      conversationId,
      'messageId',
    );
    await batchDelete(this.db.doc, this.table, keys);
  }
}
