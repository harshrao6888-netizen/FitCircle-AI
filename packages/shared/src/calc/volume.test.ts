import { describe, expect, it } from 'vitest';
import { setVolumeKg } from './volume';

describe('setVolumeKg', () => {
  it('matches the spec example (bench press 1,630 kg)', () => {
    expect(
      setVolumeKg([
        { weightKg: 50, reps: 12, completed: true },
        { weightKg: 55, reps: 10, completed: true },
        { weightKg: 60, reps: 8, completed: true },
      ]),
    ).toBe(1630);
  });

  it('ignores incomplete sets and sets missing weight or reps', () => {
    expect(
      setVolumeKg([
        { weightKg: 50, reps: 12, completed: true },
        { weightKg: 100, reps: 5, completed: false },
        { weightKg: null, reps: 10, completed: true },
        { weightKg: 40, reps: undefined, completed: true },
      ]),
    ).toBe(600);
  });

  it('returns 0 for no sets', () => {
    expect(setVolumeKg([])).toBe(0);
  });

  it('avoids floating point noise', () => {
    expect(setVolumeKg([{ weightKg: 61.235, reps: 3, completed: true }])).toBe(183.705);
  });
});
