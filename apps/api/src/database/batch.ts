import {
  BatchWriteCommand,
  QueryCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Batch-delete keys (25 per request), retrying unprocessed items with backoff. */
export async function batchDelete(
  doc: DynamoDBDocumentClient,
  table: string,
  keys: Record<string, unknown>[],
): Promise<void> {
  for (let i = 0; i < keys.length; i += 25) {
    let requests = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
    for (let attempt = 0; requests.length; attempt++) {
      if (attempt > 6) throw new Error(`Batch delete on ${table} did not complete`);
      if (attempt) await sleep(50 * 2 ** attempt);
      const res = await doc.send(new BatchWriteCommand({ RequestItems: { [table]: requests } }));
      requests = (res.UnprocessedItems?.[table] ?? []) as typeof requests;
    }
  }
}

/** Query every key in one partition (key attributes only). */
export async function queryPartitionKeys(
  doc: DynamoDBDocumentClient,
  table: string,
  pk: string,
  pkValue: string,
  sk?: string,
): Promise<Record<string, unknown>[]> {
  const keys: Record<string, unknown>[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const res = await doc.send(
      new QueryCommand({
        TableName: table,
        KeyConditionExpression: '#pk = :pk',
        ExpressionAttributeNames: { '#pk': pk, ...(sk ? { '#sk': sk } : {}) },
        ExpressionAttributeValues: { ':pk': pkValue },
        ProjectionExpression: sk ? '#pk, #sk' : '#pk',
        ExclusiveStartKey: start,
      }),
    );
    keys.push(...((res.Items ?? []) as Record<string, unknown>[]));
    start = res.LastEvaluatedKey;
  } while (start);
  return keys;
}
