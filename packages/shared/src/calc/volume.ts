export interface VolumeSet {
  weightKg?: number | null;
  reps?: number | null;
  completed: boolean;
}

/**
 * Weighted volume = Σ(weight × reps) over completed sets.
 * Only meaningful for `weight_reps` exercises; callers must not pass bodyweight or duration sets.
 * Sets missing weight or reps contribute nothing.
 */
export function setVolumeKg(sets: readonly VolumeSet[]): number {
  let total = 0;
  for (const s of sets) {
    if (!s.completed || s.weightKg == null || s.reps == null) continue;
    if (s.weightKg < 0 || s.reps < 0) continue;
    total += s.weightKg * s.reps;
  }
  // Avoid floating point noise such as 1630.0000000002 from lb-converted weights.
  return Math.round(total * 1000) / 1000;
}
