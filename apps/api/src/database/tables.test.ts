import { describe, expect, it } from 'vitest';
import { createTableInput, TABLE_NAMES, tableNames } from './tables';

describe('table definitions', () => {
  it('defines the 10 documented tables', () => {
    expect(TABLE_NAMES).toHaveLength(10);
    expect(tableNames('fitcircle-dev').WorkoutSessions).toBe('fitcircle-dev-WorkoutSessions');
  });

  it('uses on-demand billing and declares only key attributes', () => {
    const input = createTableInput('p', 'WorkoutSessions');
    expect(input.BillingMode).toBe('PAY_PER_REQUEST');
    expect(input.AttributeDefinitions?.map((a) => a.AttributeName).sort()).toEqual([
      'completedAt',
      'sessionId',
      'userId',
    ]);
    expect(input.GlobalSecondaryIndexes?.[0]?.IndexName).toBe('GSI1');
  });

  it('creates hash-only key for Users', () => {
    expect(createTableInput('p', 'Users').KeySchema).toEqual([
      { AttributeName: 'userId', KeyType: 'HASH' },
    ]);
  });
});
