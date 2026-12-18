import { describe, expect, it } from 'vitest';
import { addDays, addMonths, rangeStart } from './index';

describe('calendar dates', () => {
  it('adds days across months and leap years', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('clamps month arithmetic to the last day', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2026-12-18', -3)).toBe('2026-09-18');
  });

  it('computes inclusive period starts', () => {
    expect(rangeStart('1w', '2026-12-18')).toBe('2026-12-12');
    expect(rangeStart('1m', '2026-12-18')).toBe('2026-11-19');
    expect(rangeStart('3m', '2026-12-18')).toBe('2026-09-19');
    expect(rangeStart('all', '2026-12-18')).toBeUndefined();
  });
});
