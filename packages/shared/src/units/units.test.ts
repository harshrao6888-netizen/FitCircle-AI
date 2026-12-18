import { describe, expect, it } from 'vitest';
import { displayLength, displayWeight, kgToLb, lbToKg, parseLength, parseWeight } from './index';

describe('unit conversion', () => {
  it('converts kg and lb with exact factor', () => {
    expect(lbToKg(1)).toBe(0.45359237);
    expect(kgToLb(0.45359237)).toBeCloseTo(1, 12);
  });

  it('round-trips imperial weights through canonical storage', () => {
    for (const lb of [45, 135, 137.5, 225, 315]) {
      expect(displayWeight(parseWeight(lb, 'imperial'), 'imperial')).toBe(lb);
    }
  });

  it('keeps metric values unchanged', () => {
    expect(parseWeight(62.5, 'metric')).toBe(62.5);
    expect(displayWeight(62.5, 'metric')).toBe(62.5);
  });

  it('converts lengths', () => {
    expect(parseLength(70, 'imperial')).toBe(177.8);
    expect(displayLength(177.8, 'imperial')).toBe(70);
    expect(displayLength(180, 'metric')).toBe(180);
  });
});
