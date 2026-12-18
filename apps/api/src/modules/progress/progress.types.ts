import type { ProgressEntry } from '@fitcircle/shared';

export interface ProgressItem extends ProgressEntry {
  userId: string;
}

/** The Users fields progress reads and maintains. */
export interface UserWeights {
  timezone: string;
  startingWeightKg: number;
  startingWeightDate: string;
  currentWeightKg: number;
  currentWeightDate: string;
  targetWeightKg?: number;
}
