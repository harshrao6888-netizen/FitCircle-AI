import { loadConfig, loadDotEnv, type Config } from '../../config/env';

/**
 * Shared guard for database scripts. Scripts run against DynamoDB Local by default.
 * Running against real AWS requires --allow-aws and is refused for production prefixes
 * (production tables are managed by infrastructure/dynamodb.yml). The one exception is a
 * script that declares itself `productionSafe` (the idempotent system-exercise seed), and
 * only when --confirm-production is also passed (docs/DEPLOYMENT.md §6, step 8).
 */
export function scriptConfig(
  argv = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
  options: { productionSafe?: boolean } = {},
): Config {
  if (env === process.env) loadDotEnv();
  const config = loadConfig(env);
  const allowAws = argv.includes('--allow-aws');
  if (!config.aws.dynamodbEndpoint) {
    if (!allowAws) {
      throw new Error(
        'DYNAMODB_ENDPOINT is not set. Refusing to touch real AWS without --allow-aws.',
      );
    }
    if (config.isProduction || /prod/.test(config.aws.tablePrefix)) {
      if (!options.productionSafe)
        throw new Error('Refusing to run database scripts against production resources.');
      if (!argv.includes('--confirm-production'))
        throw new Error(
          `This writes to the production tables "${config.aws.tablePrefix}-*". Re-run with --confirm-production.`,
        );
    }
  }
  return config;
}
