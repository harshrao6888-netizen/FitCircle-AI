import { describe, expect, it } from 'vitest';
import { BASE_ENV } from '../../test/helpers';
import { scriptConfig } from './common';

const aws = { ...BASE_ENV, DYNAMODB_ENDPOINT: '' };
const prod = {
  ...aws,
  NODE_ENV: 'production',
  DYNAMODB_TABLE_PREFIX: 'fitcircle-prod',
  AI_PROVIDER: 'openai',
};

describe('scriptConfig (database script guard)', () => {
  it('runs against DynamoDB Local without flags', () => {
    expect(scriptConfig([], BASE_ENV).aws.tablePrefix).toBe('fitcircle-test');
  });

  it('needs --allow-aws for real AWS and refuses production prefixes', () => {
    expect(() => scriptConfig([], { ...aws, DYNAMODB_TABLE_PREFIX: 'fitcircle-dev' })).toThrow(
      /--allow-aws/,
    );
    expect(
      scriptConfig(['--allow-aws'], { ...aws, DYNAMODB_TABLE_PREFIX: 'fitcircle-dev' }),
    ).toBeTruthy();
    expect(() => scriptConfig(['--allow-aws'], prod)).toThrow(/production/);
  });

  it('lets only a script that opts in run on production, and only with --confirm-production', () => {
    expect(() => scriptConfig(['--allow-aws'], prod, { productionSafe: true })).toThrow(
      /--confirm-production/,
    );
    expect(
      scriptConfig(['--allow-aws', '--confirm-production'], prod, { productionSafe: true }).aws
        .tablePrefix,
    ).toBe('fitcircle-prod');
    // Scripts that create or drop tables never opt in.
    expect(() => scriptConfig(['--allow-aws', '--confirm-production'], prod)).toThrow(/production/);
  });
});
