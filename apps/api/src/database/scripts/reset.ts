import { createDatabase } from '../client';
import { dropTables, ensureTables } from '../schema';
import { loadConfig, loadDotEnv } from '../../config/env';

/** Local only: drops and recreates all tables for the prefix. Requires --yes. */
loadDotEnv();
const config = loadConfig();
if (!config.aws.dynamodbEndpoint) {
  throw new Error('db:reset only runs against DynamoDB Local (DYNAMODB_ENDPOINT must be set).');
}
if (!process.argv.includes('--yes')) {
  console.log(
    `This deletes ALL data in tables "${config.aws.tablePrefix}-*" on ${config.aws.dynamodbEndpoint}.`,
  );
  console.log('Re-run with: pnpm db:reset -- --yes');
  process.exit(1);
}
const { client } = createDatabase(config.aws);
const dropped = await dropTables(client, config.aws.tablePrefix);
const created = await ensureTables(client, config.aws.tablePrefix);
console.log(
  `Dropped ${dropped.length} and created ${created.length} table(s). Run pnpm db:seed next.`,
);
