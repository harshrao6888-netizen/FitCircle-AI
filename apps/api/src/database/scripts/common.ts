import { loadConfig, loadDotEnv, type Config } from '../../config/env';

/**
 * Shared guard for database scripts. Scripts run against DynamoDB Local by default.
 * Running against real AWS requires --allow-aws and is refused for production prefixes
 * (production tables are managed by infrastructure/dynamodb.yml).
 */
export function scriptConfig(argv = process.argv.slice(2)): Config {
  loadDotEnv();
  const config = loadConfig();
  const allowAws = argv.includes('--allow-aws');
  if (!config.aws.dynamodbEndpoint) {
    if (!allowAws) {
      throw new Error(
        'DYNAMODB_ENDPOINT is not set. Refusing to touch real AWS without --allow-aws.',
      );
    }
    if (config.isProduction || /prod/.test(config.aws.tablePrefix)) {
      throw new Error('Refusing to run database scripts against production resources.');
    }
  }
  return config;
}
