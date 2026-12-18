import { LIMITS } from '../constants/limits';
import type { TrackingType } from '../constants/enums';

/** One performed exercise in one session (the ExerciseHistory projection). */
export interface HistoryEntry {
  sessionId: string;
  completedAt: string;
  trackingType: TrackingType;
  sets: { weightKg?: number; reps?: number; durationSec?: number }[];
}

interface Achieved {
  sessionId: string;
  achievedAt: string;
}

export interface ExerciseRecords {
  heaviestSet?: { weightKg: number; reps: number } & Achieved;
  bestSessionVolume?: { volumeKg: number } & Achieved;
  maxRepsInSet?: { reps: number } & Achieved;
  maxSessionReps?: { reps: number } & Achieved;
  longestSet?: { durationSec: number } & Achieved;
  longestSessionDuration?: { durationSec: number } & Achieved;
  /** Best reps at each distinct weight (heaviest weights kept when over the cap). */
  repsAtWeight?: ({ weightKg: number; reps: number } & Achieved)[];
  lastAchievedAt?: string;
}

export const RECORD_TYPES = [
  'heaviestSet',
  'bestSessionVolume',
  'maxRepsInSet',
  'maxSessionReps',
  'longestSet',
  'longestSessionDuration',
] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Personal records for one exercise, recomputed from its full history (never incremented).
 * Entries are processed oldest first and a record changes only when strictly beaten, so a
 * tie keeps the earlier achievement. Heaviest-set ties on weight go to more reps.
 */
export function computeRecords(entries: readonly HistoryEntry[]): ExerciseRecords {
  const r: ExerciseRecords = {};
  const atWeight = new Map<number, { weightKg: number; reps: number } & Achieved>();
  const sorted = [...entries].sort((a, b) => a.completedAt.localeCompare(b.completedAt));

  for (const e of sorted) {
    const at = { sessionId: e.sessionId, achievedAt: e.completedAt };
    if (e.trackingType === 'duration') {
      let total = 0;
      for (const s of e.sets) {
        const d = s.durationSec ?? 0;
        if (d <= 0) continue;
        total += d;
        if (!r.longestSet || d > r.longestSet.durationSec) r.longestSet = { durationSec: d, ...at };
      }
      if (total > 0 && (!r.longestSessionDuration || total > r.longestSessionDuration.durationSec))
        r.longestSessionDuration = { durationSec: total, ...at };
      continue;
    }

    let sessionReps = 0;
    let volume = 0;
    for (const s of e.sets) {
      const reps = s.reps ?? 0;
      if (reps <= 0) continue;
      sessionReps += reps;
      if (!r.maxRepsInSet || reps > r.maxRepsInSet.reps) r.maxRepsInSet = { reps, ...at };
      if (e.trackingType !== 'weight_reps' || s.weightKg === undefined) continue;
      const w = s.weightKg;
      volume += w * reps;
      const h = r.heaviestSet;
      if (!h || w > h.weightKg || (w === h.weightKg && reps > h.reps))
        r.heaviestSet = { weightKg: w, reps, ...at };
      const best = atWeight.get(w);
      if (!best || reps > best.reps) atWeight.set(w, { weightKg: w, reps, ...at });
    }
    if (sessionReps > 0 && (!r.maxSessionReps || sessionReps > r.maxSessionReps.reps))
      r.maxSessionReps = { reps: sessionReps, ...at };
    volume = round3(volume);
    if (volume > 0 && (!r.bestSessionVolume || volume > r.bestSessionVolume.volumeKg))
      r.bestSessionVolume = { volumeKg: volume, ...at };
  }

  if (atWeight.size) {
    r.repsAtWeight = [...atWeight.values()]
      .sort((a, b) => b.weightKg - a.weightKg)
      .slice(0, LIMITS.repsAtWeightEntries);
  }
  const dates = [
    ...RECORD_TYPES.map((t) => r[t]?.achievedAt),
    ...(r.repsAtWeight ?? []).map((x) => x.achievedAt),
  ].filter((d): d is string => !!d);
  if (dates.length) r.lastAchievedAt = dates.sort().at(-1);
  return r;
}

export interface NewRecord {
  type: RecordType;
  /** The record value in canonical units (kg, seconds). */
  value: { weightKg?: number; reps?: number; volumeKg?: number; durationSec?: number };
  /** The previous best it beat. */
  previous: { weightKg?: number; reps?: number; volumeKg?: number; durationSec?: number };
}

/**
 * Records a session set at the time it happened: compares history strictly before the session
 * with history including it. A first-ever performance is not counted as a record.
 */
export function newRecordsForSession(
  entries: readonly HistoryEntry[],
  sessionId: string,
): NewRecord[] {
  const self = entries.find((e) => e.sessionId === sessionId);
  if (!self) return [];
  const before = entries.filter((e) => e.completedAt < self.completedAt);
  if (!before.length) return [];
  const prev = computeRecords(before);
  const next = computeRecords([...before, self]);
  const out: NewRecord[] = [];
  for (const type of RECORD_TYPES) {
    const n = next[type];
    const p = prev[type];
    if (!n || !p || n.sessionId !== sessionId) continue;
    const { sessionId: _s, achievedAt: _a, ...value } = n;
    const { sessionId: _ps, achievedAt: _pa, ...previous } = p;
    out.push({ type, value, previous });
  }
  return out;
}
