import { describe, expect, it } from 'vitest';
import { utcBounds, zonedDayStartUtc } from '../time';

describe('zonedDayStartUtc', () => {
  it('converts local midnight to UTC', () => {
    expect(zonedDayStartUtc('2026-12-18', 'Asia/Kolkata')).toBe('2026-12-17T18:30:00.000Z');
    expect(zonedDayStartUtc('2026-12-18', 'UTC')).toBe('2026-12-18T00:00:00.000Z');
    expect(zonedDayStartUtc('2026-12-18', 'America/New_York')).toBe('2026-12-18T05:00:00.000Z');
  });

  it('handles daylight saving days', () => {
    // US DST starts 2026-03-08; midnight is still EST (UTC-5).
    expect(zonedDayStartUtc('2026-03-08', 'America/New_York')).toBe('2026-03-08T05:00:00.000Z');
    expect(zonedDayStartUtc('2026-03-09', 'America/New_York')).toBe('2026-03-09T04:00:00.000Z');
  });
});

describe('utcBounds', () => {
  it('covers whole local days inclusively', () => {
    expect(utcBounds('Asia/Kolkata', '2026-12-01', '2026-12-18')).toEqual({
      start: '2026-11-30T18:30:00.000Z',
      end: '2026-12-18T18:29:59.999Z',
    });
  });

  it('leaves open ends unbounded', () => {
    expect(utcBounds('UTC')).toEqual({ start: '0000', end: '9999' });
  });
});
