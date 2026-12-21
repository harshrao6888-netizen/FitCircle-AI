import {
  displayWeight,
  isSetDone,
  type Exercise,
  type PreviousPerformance,
  type UnitSystem,
  type WorkoutExercise,
  type WorkoutSession,
  type WorkoutSet,
  type WorkoutUpdateInput,
} from '@fitcircle/shared';
import { ulid } from 'ulid';

export const MAX_SETS = 20;
export const MAX_EXERCISES = 30;

/** Session → PATCH body (server-owned fields such as snapshot and order are omitted). */
export function toUpdateBody(s: WorkoutSession): WorkoutUpdateInput {
  return {
    expectedVersion: s.version,
    notes: s.notes?.trim() ? s.notes : null,
    exercises: s.exercises.map((e) => ({
      entryId: e.entryId,
      exerciseId: e.exerciseId,
      skipped: e.skipped,
      ...(e.notes ? { notes: e.notes } : {}),
      ...(e.restSec !== undefined ? { restSec: e.restSec } : {}),
      sets: e.sets,
    })),
  };
}

/** A blank set for an exercise, copying the previous set's values when there is one. */
function nextSet(e: WorkoutExercise, previous?: PreviousPerformance): WorkoutSet {
  const last = e.sets.at(-1);
  const prev = previous?.sets[e.sets.length];
  const base = prev ?? last;
  if (e.snapshot.trackingType === 'duration')
    return { setId: ulid(), completed: false, durationSec: base?.durationSec };
  return {
    setId: ulid(),
    completed: false,
    reps: base?.reps,
    ...(base?.weightKg !== undefined ? { weightKg: base.weightKg } : {}),
  };
}

/** New exercise entry from the library, pre-filled from last time (or one empty set). */
export function entryFromExercise(ex: Exercise, previous?: PreviousPerformance): WorkoutExercise {
  const entry: WorkoutExercise = {
    entryId: ulid(),
    exerciseId: ex.exerciseId,
    order: 0,
    skipped: false,
    restSec: ex.trackingType === 'weight_reps' ? 90 : 60,
    snapshot: {
      name: ex.name,
      trackingType: ex.trackingType,
      primaryMuscle: ex.primaryMuscle,
      equipment: ex.equipment,
    },
    sets: [],
  };
  const count = Math.max(1, Math.min(previous?.sets.length ?? 1, MAX_SETS));
  for (let i = 0; i < count; i++) entry.sets.push(nextSet(entry, previous));
  return entry;
}

const mapExercise = (
  s: WorkoutSession,
  entryId: string,
  fn: (e: WorkoutExercise) => WorkoutExercise,
): WorkoutSession => ({
  ...s,
  exercises: s.exercises.map((e) => (e.entryId === entryId ? fn(e) : e)),
});

export const addSet = (s: WorkoutSession, entryId: string, previous?: PreviousPerformance) =>
  mapExercise(s, entryId, (e) =>
    e.sets.length >= MAX_SETS ? e : { ...e, sets: [...e.sets, nextSet(e, previous)] },
  );

/** Remove the last set; an exercise keeps at least one. */
export const removeLastSet = (s: WorkoutSession, entryId: string) =>
  mapExercise(s, entryId, (e) => (e.sets.length <= 1 ? e : { ...e, sets: e.sets.slice(0, -1) }));

export const updateSet = (
  s: WorkoutSession,
  entryId: string,
  setId: string,
  patch: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationSec' | 'completed'>>,
) =>
  mapExercise(s, entryId, (e) => ({
    ...e,
    sets: e.sets.map((x) => (x.setId === setId ? withoutUndefined({ ...x, ...patch }) : x)),
  }));

/**
 * Toggle a set's completion. When marking done with empty fields, fill them from the
 * target or last time's set so one tap logs "as planned".
 */
export function toggleSetDone(
  s: WorkoutSession,
  entryId: string,
  setId: string,
  previous?: PreviousPerformance,
): WorkoutSession {
  return mapExercise(s, entryId, (e) => ({
    ...e,
    sets: e.sets.map((x, i) => {
      if (x.setId !== setId) return x;
      if (x.completed) return { ...x, completed: false };
      const hint = { ...previous?.sets[i], ...x.target };
      return withoutUndefined({
        ...x,
        completed: true,
        ...(e.snapshot.trackingType === 'duration'
          ? { durationSec: x.durationSec ?? hint.durationSec }
          : { reps: x.reps ?? hint.reps, weightKg: x.weightKg ?? hint.weightKg }),
      });
    }),
  }));
}

/**
 * For a workout logged after training: every set with values on an exercise that wasn't skipped
 * counts as done (reps for rep-based exercises, a time for timed ones).
 */
export function markFilledSetsDone(s: WorkoutSession): WorkoutSession {
  return {
    ...s,
    exercises: s.exercises.map((e) =>
      e.skipped
        ? e
        : {
            ...e,
            sets: e.sets.map((x) =>
              isSetDone({ ...x, completed: true }, e.snapshot.trackingType)
                ? { ...x, completed: true }
                : x,
            ),
          },
    ),
  };
}

export const setExercise = (
  s: WorkoutSession,
  entryId: string,
  patch: Partial<Pick<WorkoutExercise, 'skipped' | 'restSec' | 'notes'>>,
) => mapExercise(s, entryId, (e) => ({ ...e, ...patch }));

export const removeExercise = (s: WorkoutSession, entryId: string): WorkoutSession => ({
  ...s,
  exercises: s.exercises.filter((e) => e.entryId !== entryId),
});

export function moveExercise(s: WorkoutSession, entryId: string, delta: -1 | 1): WorkoutSession {
  const i = s.exercises.findIndex((e) => e.entryId === entryId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= s.exercises.length) return s;
  const list = [...s.exercises];
  [list[i], list[j]] = [list[j]!, list[i]!];
  return { ...s, exercises: list };
}

export function addExercises(
  s: WorkoutSession,
  list: Exercise[],
  previous: Record<string, PreviousPerformance>,
): WorkoutSession {
  const room = MAX_EXERCISES - s.exercises.length;
  return {
    ...s,
    exercises: [
      ...s.exercises,
      ...list.slice(0, room).map((ex) => entryFromExercise(ex, previous[ex.exerciseId])),
    ],
  };
}

/** Sets that are not done (and will not count) in non-skipped exercises. */
export function pendingSetCount(s: WorkoutSession): number {
  return s.exercises
    .filter((e) => !e.skipped)
    .reduce((n, e) => n + e.sets.filter((x) => !isSetDone(x, e.snapshot.trackingType)).length, 0);
}

export function withoutUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** "60 kg × 8", "× 12", "+10 kg × 8", "1:30". */
export function formatSet(
  set: { weightKg?: number; reps?: number; durationSec?: number },
  trackingType: WorkoutExercise['snapshot']['trackingType'],
  units: UnitSystem,
): string {
  const unit = units === 'metric' ? 'kg' : 'lb';
  if (trackingType === 'duration') return formatClock(set.durationSec ?? 0);
  const reps = set.reps ?? '–';
  if (set.weightKg === undefined) return `× ${reps}`;
  const w = displayWeight(set.weightKg, units);
  return trackingType === 'bodyweight_reps' ? `+${w} ${unit} × ${reps}` : `${w} ${unit} × ${reps}`;
}

/** Parse "1:30", "90" (seconds) or "1:05:00". */
export function parseDuration(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^\d+(:\d{0,2}){0,2}$/.test(t)) return undefined;
  const parts = t.split(':').map((p) => Number(p || 0));
  return parts.reduce((total, p) => total * 60 + p, 0) || undefined;
}

/** Seconds → "m:ss" or "h:mm:ss". */
export function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// ── Local draft reconciliation ───────────────────────────────────────────────

export interface WorkoutDraft {
  userId: string;
  session: WorkoutSession;
  /** Server version the draft's edits are based on. */
  baseVersion: number;
  /** True while the draft holds edits the server has not acknowledged. */
  dirty: boolean;
}

export type Reconciled =
  | { kind: 'none' }
  | { kind: 'server'; session: WorkoutSession }
  | { kind: 'draft'; session: WorkoutSession }
  | { kind: 'conflict'; draft: WorkoutSession; server: WorkoutSession };

/**
 * Decide what to show when the active-workout page loads.
 * `server` is undefined when the server could not be reached (offline): fall back to the draft.
 */
export function reconcile(
  draft: WorkoutDraft | null,
  server: WorkoutSession | null | undefined,
  userId: string,
): Reconciled {
  const mine = draft && draft.userId === userId ? draft : null;
  if (server === undefined)
    return mine ? { kind: 'draft', session: mine.session } : { kind: 'none' };
  if (!server) return { kind: 'none' };
  if (!mine || mine.session.sessionId !== server.sessionId || !mine.dirty)
    return { kind: 'server', session: server };
  if (mine.baseVersion === server.version)
    return { kind: 'draft', session: { ...mine.session, version: server.version } };
  return { kind: 'conflict', draft: { ...mine.session, version: server.version }, server };
}

/** Column template for a set row; header and rows must match. */
export const setGridCols = (trackingType: WorkoutExercise['snapshot']['trackingType']) =>
  trackingType === 'duration'
    ? 'grid-cols-[1.75rem_minmax(0,1fr)_5.5rem_2.75rem]'
    : 'grid-cols-[1.75rem_minmax(0,1fr)_4.25rem_3.5rem_2.75rem]';
