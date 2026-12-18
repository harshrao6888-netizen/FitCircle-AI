const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

export interface WeightPoint {
  date: string;
  weightKg: number;
}

export interface ProgressStats {
  startingWeightKg: number;
  startingWeightDate: string;
  currentWeightKg: number;
  currentWeightDate: string;
  targetWeightKg?: number;
  /** Current − starting (negative means weight went down). */
  changeKg: number;
  /** Change relative to the starting weight, in percent (1 decimal). */
  changePct: number;
  /** Target − current, when a target is set. */
  toTargetKg?: number;
  /** Last − first entry within the selected period (needs two entries). */
  periodChangeKg?: number;
}

/** Weight statistics. Describes weight change only, never body composition. */
export function progressStats(
  profile: {
    startingWeightKg: number;
    startingWeightDate: string;
    currentWeightKg: number;
    currentWeightDate: string;
    targetWeightKg?: number;
  },
  periodEntries: readonly WeightPoint[] = [],
): ProgressStats {
  const changeKg = round(profile.currentWeightKg - profile.startingWeightKg, 3);
  const sorted = [...periodEntries].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const last = sorted.at(-1);
  return {
    startingWeightKg: profile.startingWeightKg,
    startingWeightDate: profile.startingWeightDate,
    currentWeightKg: profile.currentWeightKg,
    currentWeightDate: profile.currentWeightDate,
    ...(profile.targetWeightKg !== undefined
      ? {
          targetWeightKg: profile.targetWeightKg,
          toTargetKg: round(profile.targetWeightKg - profile.currentWeightKg, 3),
        }
      : {}),
    changeKg,
    changePct: round((changeKg / profile.startingWeightKg) * 100, 1),
    ...(first && last && sorted.length > 1
      ? { periodChangeKg: round(last.weightKg - first.weightKg, 3) }
      : {}),
  };
}
