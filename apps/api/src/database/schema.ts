import {
  CreateTableCommand,
  DeleteTableCommand,
  ListTablesCommand,
  waitUntilTableExists,
  waitUntilTableNotExists,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { createTableInput, TABLE_NAMES } from './tables';

export async function listAllTables(client: DynamoDBClient): Promise<string[]> {
  const names: string[] = [];
  let start: string | undefined;
  do {
    const res = await client.send(new ListTablesCommand({ ExclusiveStartTableName: start }));
    names.push(...(res.TableNames ?? []));
    start = res.LastEvaluatedTableName;
  } while (start);
  return names;
}

/** Create any missing tables for the prefix. Idempotent. Returns names of tables created. */
export async function ensureTables(client: DynamoDBClient, prefix: string): Promise<string[]> {
  const existing = new Set(await listAllTables(client));
  const created: string[] = [];
  for (const name of TABLE_NAMES) {
    const input = createTableInput(prefix, name);
    if (existing.has(input.TableName!)) continue;
    await client.send(new CreateTableCommand(input));
    await waitUntilTableExists({ client, maxWaitTime: 60 }, { TableName: input.TableName! });
    created.push(input.TableName!);
  }
  return created;
}

/** Delete all tables for the prefix. Callers must guard against non-local use. */
export async function dropTables(client: DynamoDBClient, prefix: string): Promise<string[]> {
  const existing = new Set(await listAllTables(client));
  const dropped: string[] = [];
  for (const name of TABLE_NAMES) {
    const table = `${prefix}-${name}`;
    if (!existing.has(table)) continue;
    await client.send(new DeleteTableCommand({ TableName: table }));
    await waitUntilTableNotExists({ client, maxWaitTime: 60 }, { TableName: table });
    dropped.push(table);
  }
  return dropped;
}
