import { createDatabase } from '../client';
import { ensureTables } from '../schema';
import { scriptConfig } from './common';

const config = scriptConfig();
const { client } = createDatabase(config.aws);
const target = config.aws.dynamodbEndpoint ?? `AWS ${config.aws.region}`;

const created = await ensureTables(client, config.aws.tablePrefix);
console.log(
  created.length
    ? `Created ${created.length} table(s) on ${target}:\n  ${created.join('\n  ')}`
    : `All tables for prefix "${config.aws.tablePrefix}" already exist on ${target}.`,
);
