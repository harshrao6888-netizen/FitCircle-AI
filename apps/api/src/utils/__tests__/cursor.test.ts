import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from '../cursor';

const keys = ['userId', 'sessionId', 'completedAt'];

describe('cursor', () => {
  it('round-trips a key for the same user', () => {
    const key = { userId: 'u1', sessionId: 'S', completedAt: 't' };
    expect(decodeCursor(encodeCursor(key), { name: 'userId', value: 'u1' }, keys)).toEqual(key);
  });

  it("rejects another user's cursor, unknown fields and garbage", () => {
    const other = encodeCursor({ userId: 'u2', sessionId: 'S' });
    expect(() => decodeCursor(other, { name: 'userId', value: 'u1' }, keys)).toThrow(
      'Invalid cursor',
    );
    const extra = encodeCursor({ userId: 'u1', evil: 'x' });
    expect(() => decodeCursor(extra, { name: 'userId', value: 'u1' }, keys)).toThrow(
      'Invalid cursor',
    );
    expect(() => decodeCursor('%%%', { name: 'userId', value: 'u1' }, keys)).toThrow(
      'Invalid cursor',
    );
    expect(decodeCursor(undefined, { name: 'userId', value: 'u1' }, keys)).toBeUndefined();
  });
});
