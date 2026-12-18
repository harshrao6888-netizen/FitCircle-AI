import { describe, expect, it } from 'vitest';
import { formatRecord } from './format';

describe('formatRecord', () => {
  it('formats each record type in the user units', () => {
    expect(formatRecord('heaviestSet', { weightKg: 61.235, reps: 5 }, 'imperial')).toBe(
      '135 lb × 5',
    );
    expect(formatRecord('heaviestSet', { weightKg: 60, reps: 8 }, 'metric')).toBe('60 kg × 8');
    expect(formatRecord('bestSessionVolume', { volumeKg: 1630 }, 'metric')).toBe(
      `${(1630).toLocaleString()} kg`,
    );
    expect(formatRecord('maxSessionReps', { reps: 42 }, 'metric')).toBe('42 reps');
    expect(formatRecord('longestSet', { durationSec: 95 }, 'metric')).toBe('1:35');
  });
});
