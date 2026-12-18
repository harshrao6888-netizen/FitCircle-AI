import {
  displayWeight,
  parseWeight,
  type Exercise,
  type Routine,
  type RoutineCreateInput,
  type RoutineExercise,
  type TrackingType,
  type UnitSystem,
  type Weekday,
} from '@fitcircle/shared';

/** One planned set in the editor. Weight is in the user's display units. */
export interface EditorSet {
  key: string;
  reps?: number;
  weight?: number;
  durationSec?: number;
}

/** One exercise row in the routine editor. */
export interface EditorEntry {
  key: string;
  entryId?: string;
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  primaryMuscle: Exercise['primaryMuscle'];
  sets: EditorSet[];
  restSec: number;
}

export interface EditorState {
  name: string;
  description: string;
  scheduledDays: Weekday[];
  exercises: EditorEntry[];
}

let tempKey = 0;
const nextKey = () => `new-${++tempKey}`;

export const MAX_SETS = 20;

export const DEFAULT_TARGETS: Record<
  TrackingType,
  { count: number; set: Omit<EditorSet, 'key'>; restSec: number }
> = {
  weight_reps: { count: 3, set: { reps: 10 }, restSec: 90 },
  bodyweight_reps: { count: 3, set: { reps: 10 }, restSec: 60 },
  duration: { count: 1, set: { durationSec: 60 }, restSec: 60 },
};

export function entryFromExercise(e: Exercise): EditorEntry {
  const d = DEFAULT_TARGETS[e.trackingType];
  return {
    key: nextKey(),
    exerciseId: e.exerciseId,
    exerciseName: e.name,
    trackingType: e.trackingType,
    primaryMuscle: e.primaryMuscle,
    sets: Array.from({ length: d.count }, () => ({ key: nextKey(), ...d.set })),
    restSec: d.restSec,
  };
}

/** Append a set that copies the last one (or the type's default). */
export function addSet(entry: EditorEntry): EditorEntry {
  if (entry.sets.length >= MAX_SETS) return entry;
  const last = entry.sets.at(-1);
  const base = last
    ? { reps: last.reps, weight: last.weight, durationSec: last.durationSec }
    : DEFAULT_TARGETS[entry.trackingType].set;
  return { ...entry, sets: [...entry.sets, { key: nextKey(), ...base }] };
}

/** Remove a set; an exercise always keeps at least one. */
export function removeSet(entry: EditorEntry, setKey: string): EditorEntry {
  if (entry.sets.length <= 1) return entry;
  return { ...entry, sets: entry.sets.filter((s) => s.key !== setKey) };
}

export function updateSet(
  entry: EditorEntry,
  setKey: string,
  patch: Partial<Omit<EditorSet, 'key'>>,
): EditorEntry {
  return { ...entry, sets: entry.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)) };
}

export function stateFromRoutine(r: Routine, units: UnitSystem): EditorState {
  return {
    name: r.name,
    description: r.description ?? '',
    scheduledDays: r.scheduledDays,
    exercises: r.exercises.map((e: RoutineExercise) => ({
      key: e.entryId,
      entryId: e.entryId,
      exerciseId: e.exerciseId,
      exerciseName: e.exerciseName,
      trackingType: e.trackingType,
      primaryMuscle: e.primaryMuscle,
      sets: e.sets.map((t, i) => ({
        key: `${e.entryId}-${i}`,
        reps: t.reps,
        weight: t.weightKg === undefined ? undefined : displayWeight(t.weightKg, units),
        durationSec: t.durationSec,
      })),
      restSec: e.restSec,
    })),
  };
}

export const EMPTY_STATE: EditorState = {
  name: '',
  description: '',
  scheduledDays: [],
  exercises: [],
};

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item!);
  return copy;
}

export function toggleDay(days: Weekday[], day: Weekday): Weekday[] {
  return days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
}

/** Weekdays held by other active routines: day → routine name. */
export function dayOwners(routines: Routine[], excludeId?: string): Map<Weekday, string> {
  const owners = new Map<Weekday, string>();
  for (const r of routines) {
    if (r.routineId === excludeId || r.status !== 'active') continue;
    for (const d of r.scheduledDays) owners.set(d, r.name);
  }
  return owners;
}

/** First problem with one planned set, if any. */
function setProblem(t: EditorSet, trackingType: TrackingType): string | undefined {
  if (trackingType === 'duration')
    return t.durationSec && t.durationSec > 0 ? undefined : 'set a duration';
  if (!(t.reps && Number.isInteger(t.reps) && t.reps >= 1 && t.reps <= 100))
    return 'reps must be 1–100';
  if (t.weight !== undefined && (Number.isNaN(t.weight) || t.weight < 0))
    return 'enter a valid weight';
  return undefined;
}

/** Client-side checks mirroring the API, keyed by entry key. */
export function validateState(s: EditorState): {
  name?: string;
  entries: Record<string, string>;
} {
  const entries: Record<string, string> = {};
  for (const e of s.exercises) {
    if (!e.sets.length || e.sets.length > MAX_SETS) {
      entries[e.key] = `Use 1–${MAX_SETS} sets`;
      continue;
    }
    const i = e.sets.findIndex((t) => setProblem(t, e.trackingType));
    if (i >= 0) entries[e.key] = `Set ${i + 1}: ${setProblem(e.sets[i]!, e.trackingType)}`;
  }
  return { name: s.name.trim() ? undefined : 'Give the routine a name', entries };
}

/** Editor state → API payload (canonical units, only fields valid for each tracking type). */
export function toRoutineInput(
  s: EditorState,
  units: UnitSystem,
): Required<Omit<RoutineCreateInput, 'description'>> & { description?: string } {
  return {
    name: s.name.trim(),
    description: s.description.trim() || undefined,
    scheduledDays: s.scheduledDays,
    exercises: s.exercises.map((e) => ({
      ...(e.entryId ? { entryId: e.entryId } : {}),
      exerciseId: e.exerciseId,
      restSec: e.restSec,
      sets: e.sets.map((t) =>
        e.trackingType === 'duration'
          ? { durationSec: t.durationSec }
          : {
              reps: t.reps,
              ...(t.weight !== undefined && !Number.isNaN(t.weight)
                ? { weightKg: parseWeight(t.weight, units) }
                : {}),
            },
      ),
    })),
  };
}

/** ISO weekday (1 = Monday) of "now" in an IANA timezone. */
export function isoWeekdayIn(timezone: string, now = new Date()): Weekday {
  const short = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone }).format(
    now,
  );
  return (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(short) + 1) as Weekday;
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!m) return `${s}s`;
  return s ? `${m}m ${s}s` : `${m} min`;
}
