import { describe, expect, it } from 'vitest';
import { localDateSchema, paginationQuerySchema, ulidSchema } from './common';

describe('common schemas', () => {
  it('applies pagination defaults and bounds', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(paginationQuerySchema.parse({ limit: '50' }).limit).toBe(50);
    expect(() => paginationQuerySchema.parse({ limit: 101 })).toThrow();
    expect(() => paginationQuerySchema.parse({ limit: 10, userId: 'x' })).toThrow();
  });

  it('validates dates and ULIDs', () => {
    expect(localDateSchema.safeParse('2026-12-18').success).toBe(true);
    expect(localDateSchema.safeParse('2026-13-01').success).toBe(false);
    expect(ulidSchema.safeParse('01JFA0Z3Q2M6V8XK4N9T7B5C1D').success).toBe(true);
    expect(ulidSchema.safeParse('not-a-ulid').success).toBe(false);
  });
});
