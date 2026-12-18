import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { AppError } from '../utils/errors';

export interface UpdateParts {
  UpdateExpression: string;
  ExpressionAttributeNames: Record<string, string>;
  ExpressionAttributeValues: Record<string, unknown>;
}

/**
 * Build a SET/REMOVE update expression. Keys with `undefined` are ignored; `null` removes the attribute.
 * Attribute names are always aliased, so reserved words are safe.
 */
export function buildUpdate(fields: Record<string, unknown>): UpdateParts {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const set: string[] = [];
  const remove: string[] = [];
  let i = 0;
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    const n = `#f${i}`;
    names[n] = key;
    if (value === null) {
      remove.push(n);
    } else {
      const v = `:v${i}`;
      values[v] = value;
      set.push(`${n} = ${v}`);
    }
    i++;
  }
  const parts = [
    set.length ? `SET ${set.join(', ')}` : '',
    remove.length ? `REMOVE ${remove.join(', ')}` : '',
  ];
  return {
    UpdateExpression: parts.filter(Boolean).join(' '),
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
}

/** Map a failed conditional transaction to a 409 the client can retry. */
export function rethrowTransactionConflict(
  err: unknown,
  message = 'The data changed, please retry',
): never {
  if (err instanceof TransactionCanceledException) throw new AppError('CONFLICT', 409, message);
  throw err;
}
