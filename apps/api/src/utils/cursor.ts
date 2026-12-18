import { AppError } from './errors';

type Key = Record<string, unknown>;

const invalid = () =>
  new AppError('VALIDATION_ERROR', 400, 'Invalid cursor', [
    { path: 'cursor', message: 'Invalid cursor' },
  ]);

/** Opaque base64url cursor wrapping DynamoDB's LastEvaluatedKey. */
export function encodeCursor(key: Key | undefined): string | undefined {
  return key ? Buffer.from(JSON.stringify(key)).toString('base64url') : undefined;
}

/**
 * Decode a cursor and reject it unless its partition key belongs to the caller, so a cursor
 * can never page into another user's data.
 */
export function decodeCursor(
  cursor: string | undefined,
  partition: { name: string; value: string },
  allowedKeys: readonly string[],
): Key | undefined {
  if (!cursor) return undefined;
  let key: unknown;
  try {
    key = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  if (!key || typeof key !== 'object' || Array.isArray(key)) throw invalid();
  const k = key as Key;
  const names = Object.keys(k);
  if (k[partition.name] !== partition.value) throw invalid();
  if (!names.every((n) => allowedKeys.includes(n) && typeof k[n] === 'string')) throw invalid();
  return k;
}
