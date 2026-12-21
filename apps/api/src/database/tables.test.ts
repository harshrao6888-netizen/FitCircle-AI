import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { createTableInput, TABLE_NAMES } from './tables';

const templatePath = fileURLToPath(
  new URL('../../../../infrastructure/dynamodb.yml', import.meta.url),
);

interface CfnTable {
  Properties: {
    TableName: string;
    BillingMode: string;
    AttributeDefinitions: unknown[];
    KeySchema: unknown[];
    GlobalSecondaryIndexes?: unknown[];
    PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: boolean };
  };
  DeletionPolicy: string;
}

describe('infrastructure/dynamodb.yml', () => {
  // CloudFormation tags (!Sub, !If, …) are read as plain values; only keys are compared here.
  const template = parse(readFileSync(templatePath, 'utf8'), { logLevel: 'silent' }) as {
    Resources: Record<string, CfnTable>;
  };

  it('defines exactly the tables the code uses, with the same keys and indexes', () => {
    expect(Object.keys(template.Resources).sort()).toEqual(
      TABLE_NAMES.map((n) => `${n}Table`).sort(),
    );
    for (const name of TABLE_NAMES) {
      const code = createTableInput('fitcircle-prod', name);
      const cfn = template.Resources[`${name}Table`]!.Properties;
      expect(cfn.TableName, name).toBe(`fitcircle-\${Environment}-${name}`);
      expect(cfn.BillingMode, name).toBe(code.BillingMode);
      expect(cfn.KeySchema, name).toEqual(code.KeySchema);
      expect(cfn.AttributeDefinitions, name).toEqual(code.AttributeDefinitions);
      expect(cfn.GlobalSecondaryIndexes, name).toEqual(code.GlobalSecondaryIndexes);
    }
  });

  it('keeps data safe: point-in-time recovery on and tables retained on stack deletion', () => {
    for (const t of Object.values(template.Resources)) {
      expect(t.Properties.PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled).toBe(true);
      expect(t.DeletionPolicy).toBe('RetainExceptOnCreate');
    }
  });
});
