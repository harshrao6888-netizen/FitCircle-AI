import type { CreateTableCommandInput } from '@aws-sdk/client-dynamodb';

/**
 * Single source of truth for table key schemas (docs/DATABASE.md §2).
 * Used by local init scripts; infrastructure/dynamodb.yml must stay in sync.
 */
export const TABLE_KEYS = {
  Users: { pk: 'userId' },
  FitnessGoals: { pk: 'userId', sk: 'goalId' },
  Exercises: { pk: 'ownerId', sk: 'exerciseId' },
  WorkoutRoutines: { pk: 'userId', sk: 'routineId' },
  WorkoutSessions: {
    pk: 'userId',
    sk: 'sessionId',
    gsis: [{ name: 'GSI1', pk: 'userId', sk: 'completedAt' }],
  },
  PersonalRecords: { pk: 'userId', sk: 'exerciseId' },
  ProgressLogs: { pk: 'userId', sk: 'date' },
  AIConversations: { pk: 'userId', sk: 'conversationId' },
  AIMessages: { pk: 'conversationId', sk: 'messageId' },
  ExerciseHistory: { pk: 'userId', sk: 'historyKey' },
} as const satisfies Record<
  string,
  { pk: string; sk?: string; gsis?: readonly { name: string; pk: string; sk: string }[] }
>;

export type TableName = keyof typeof TABLE_KEYS;
export const TABLE_NAMES = Object.keys(TABLE_KEYS) as TableName[];

export type TableNames = Record<TableName, string>;

/** Physical table names for an environment prefix, e.g. fitcircle-dev-Users. */
export function tableNames(prefix: string): TableNames {
  return Object.fromEntries(TABLE_NAMES.map((n) => [n, `${prefix}-${n}`])) as TableNames;
}

export function createTableInput(prefix: string, name: TableName): CreateTableCommandInput {
  const def: {
    pk: string;
    sk?: string;
    gsis?: readonly { name: string; pk: string; sk: string }[];
  } = TABLE_KEYS[name];
  const attrs = new Set<string>([def.pk]);
  if (def.sk) attrs.add(def.sk);
  for (const g of def.gsis ?? []) {
    attrs.add(g.pk);
    attrs.add(g.sk);
  }
  return {
    TableName: `${prefix}-${name}`,
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [...attrs].map((a) => ({ AttributeName: a, AttributeType: 'S' })),
    KeySchema: [
      { AttributeName: def.pk, KeyType: 'HASH' },
      ...(def.sk ? [{ AttributeName: def.sk, KeyType: 'RANGE' as const }] : []),
    ],
    ...(def.gsis?.length
      ? {
          GlobalSecondaryIndexes: def.gsis.map((g) => ({
            IndexName: g.name,
            KeySchema: [
              { AttributeName: g.pk, KeyType: 'HASH' as const },
              { AttributeName: g.sk, KeyType: 'RANGE' as const },
            ],
            Projection: { ProjectionType: 'ALL' as const },
          })),
        }
      : {}),
  };
}
