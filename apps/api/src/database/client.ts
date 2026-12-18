import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { Config } from '../config/env';
import { tableNames, type TableNames } from './tables';

export interface Database {
  client: DynamoDBClient;
  doc: DynamoDBDocumentClient;
  tables: TableNames;
}

export function createDatabase(aws: Config['aws']): Database {
  const client = new DynamoDBClient({
    region: aws.region,
    ...(aws.dynamodbEndpoint
      ? {
          endpoint: aws.dynamodbEndpoint,
          // DynamoDB Local accepts any credentials; real AWS uses the default provider chain (IAM role).
          credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
        }
      : {}),
  });
  const doc = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true, convertEmptyValues: false },
  });
  return { client, doc, tables: tableNames(aws.tablePrefix) };
}
