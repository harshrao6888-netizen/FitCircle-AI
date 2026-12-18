import { DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { batchDelete, queryPartitionKeys } from '../../database/batch';
import type { Database } from '../../database/client';
import { TABLE_KEYS, type TableName } from '../../database/tables';

/** Tables partitioned by the user's ID (Exercises uses ownerId = userId for custom exercises). */
const USER_PARTITIONED: TableName[] = [
  'FitnessGoals',
  'Exercises',
  'WorkoutRoutines',
  'WorkoutSessions',
  'PersonalRecords',
  'ProgressLogs',
  'ExerciseHistory',
];

export class AccountRepository {
  constructor(private readonly db: Database) {}

  /**
   * Remove every item belonging to the user across all tables. Idempotent and resumable:
   * the Users item is deleted last so a partial failure can be retried.
   */
  async deleteAllUserData(userId: string): Promise<void> {
    const { doc, tables } = this.db;

    // AI messages are partitioned by conversation, so walk the user's conversations first.
    const conversations = await queryPartitionKeys(
      doc,
      tables.AIConversations,
      'userId',
      userId,
      'conversationId',
    );
    for (const c of conversations) {
      const messages = await queryPartitionKeys(
        doc,
        tables.AIMessages,
        'conversationId',
        c.conversationId as string,
        'messageId',
      );
      await batchDelete(doc, tables.AIMessages, messages);
    }
    await batchDelete(doc, tables.AIConversations, conversations);

    for (const name of USER_PARTITIONED) {
      const def: { pk: string; sk?: string } = TABLE_KEYS[name];
      const keys = await queryPartitionKeys(doc, tables[name], def.pk, userId, def.sk);
      await batchDelete(doc, tables[name], keys);
    }

    await doc.send(new DeleteCommand({ TableName: tables.Users, Key: { userId } }));
  }
}
