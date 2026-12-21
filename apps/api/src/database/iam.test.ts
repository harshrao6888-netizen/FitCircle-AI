import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('../..', import.meta.url));
const template = parse(readFileSync(join(root, '../../infrastructure/backend.yml'), 'utf8'), {
  logLevel: 'silent',
}) as {
  Resources: {
    InstanceRole: {
      Properties: {
        Policies: { PolicyDocument: { Statement: { Action: string | string[] }[] } }[];
      };
    };
  };
};

/** SDK command → IAM actions it needs, for commands the running API sends to DynamoDB. */
const ACTION: Record<string, string[]> = {
  GetCommand: ['dynamodb:GetItem'],
  PutCommand: ['dynamodb:PutItem'],
  UpdateCommand: ['dynamodb:UpdateItem'],
  DeleteCommand: ['dynamodb:DeleteItem'],
  QueryCommand: ['dynamodb:Query'],
  BatchGetCommand: ['dynamodb:BatchGetItem'],
  BatchWriteCommand: ['dynamodb:BatchWriteItem'],
  // No IAM action of its own: each item is authorized by its per-item action.
  TransactWriteCommand: [
    'dynamodb:PutItem',
    'dynamodb:UpdateItem',
    'dynamodb:DeleteItem',
    'dynamodb:ConditionCheckItem',
  ],
  DescribeTableCommand: ['dynamodb:DescribeTable'],
};
/** Local table management only (init/reset scripts); never allowed in production. */
const LOCAL_ONLY = new Set(['CreateTableCommand', 'DeleteTableCommand', 'ListTablesCommand']);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' || f === 'test' ? [] : sources(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('infrastructure/backend.yml instance role', () => {
  const allowed = new Set(
    template.Resources.InstanceRole.Properties.Policies.flatMap((p) =>
      p.PolicyDocument.Statement.flatMap((s) => [s.Action].flat()),
    ),
  );
  const used = new Set(
    sources(join(root, 'src')).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/new (\w+Command)\(/g)].map((m) => m[1]!),
    ),
  );

  it('allows every DynamoDB operation the API uses', () => {
    const dynamo = [...used].filter((c) => c in ACTION || LOCAL_ONLY.has(c));
    expect(dynamo.length).toBeGreaterThan(5);
    const missing = dynamo
      .filter((c) => !LOCAL_ONLY.has(c))
      .flatMap((c) => ACTION[c]!.filter((a) => !allowed.has(a)).map((a) => `${c} → ${a}`));
    expect(missing).toEqual([]);
  });

  it('never allows creating, deleting or listing tables', () => {
    for (const a of [
      'dynamodb:CreateTable',
      'dynamodb:DeleteTable',
      'dynamodb:ListTables',
      'dynamodb:*',
    ])
      expect(allowed.has(a), a).toBe(false);
  });
});
