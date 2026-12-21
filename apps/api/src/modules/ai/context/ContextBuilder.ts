import {
  addDays,
  consistency,
  DIET_LABELS,
  displayLength,
  displayWeight,
  EXPERIENCE_LABELS,
  FITNESS_GOAL_LABELS,
  lengthUnit,
  MUSCLE_GROUP_LABELS,
  muscleBalance,
  progressStats,
  strengthTrend,
  WEEKDAY_LABELS,
  weightUnit,
  type ExerciseMetrics,
  type ExerciseRecords,
  type MuscleGroup,
  type Routine,
  type UnitSystem,
} from '@fitcircle/shared';
import { currentYearIn, localDateIn, utcBounds } from '../../../utils/time';
import type { UserItem } from '../../profile/profile.types';
import type { ProgressItem } from '../../progress/progress.types';
import type { RecordItem } from '../../records/records.repository';
import type { HistoryItem, SessionItem } from '../../workouts/workouts.types';
import { estimateTokens } from '../provider/MockAIProvider';
import { detectIntent, type Section } from './intent';

/** Context budget (docs/AI_INTEGRATION.md §4.4). */
export const CONTEXT_TOKEN_BUDGET = 2500;
/** Untrusted free text (custom exercise and routine names) is cut to this length. */
export const FREE_TEXT_MAX = 200;

/** Lowest priority last: these sections are dropped first when over budget. */
const PRIORITY: Section[] = [
  'profile',
  'exercise_focus',
  'weight_trend',
  'consistency',
  'recent_training',
  'prs_recent',
  'routines',
  'muscle_balance',
  'schedule',
  'snapshot',
];

/** Read-only data access, all scoped to the authenticated user (userId first). */
export interface ContextSources {
  exerciseCatalog(userId: string): Promise<{ exerciseId: string; name: string }[]>;
  activeRoutines(userId: string): Promise<Routine[]>;
  completedSessions(userId: string, bounds: { start: string; end: string }): Promise<SessionItem[]>;
  exerciseHistory(userId: string, exerciseId: string): Promise<HistoryItem[]>;
  records(userId: string): Promise<RecordItem[]>;
  progress(userId: string, from: string, to: string): Promise<ProgressItem[]>;
}

export type ContextUser = Pick<
  UserItem,
  | 'birthYear'
  | 'heightCm'
  | 'startingWeightKg'
  | 'startingWeightDate'
  | 'currentWeightKg'
  | 'currentWeightDate'
  | 'currentGoalType'
  | 'targetWeightKg'
  | 'experienceLevel'
  | 'workoutFrequency'
  | 'dietaryPreference'
  | 'dietaryPreferenceOther'
  | 'unitSystem'
  | 'timezone'
>;

export interface ContextData {
  today: string;
  user: ContextUser;
  /** Completed workouts in the last 56 local days. */
  sessions: SessionItem[];
  routines?: Routine[];
  records?: RecordItem[];
  progress?: ProgressItem[];
  focus?: { exerciseId: string; name: string; history: HistoryItem[]; records?: RecordItem }[];
}

export interface BuiltContext {
  /** Compact JSON object, one key per included section. */
  block: string;
  sections: Section[];
}

const text = (s: string | undefined) =>
  s === undefined ? undefined : s.length > FREE_TEXT_MAX ? `${s.slice(0, FREE_TEXT_MAX)}…` : s;

function ageBand(age: number): string {
  if (age < 18) return 'under 18';
  if (age >= 65) return '65+';
  const lo = age < 25 ? 18 : Math.floor((age - 25) / 10) * 10 + 25;
  return `${lo}-${lo === 18 ? 24 : lo + 9}`;
}

/** Formatting helpers in the user's units. */
function units(system: UnitSystem) {
  const wu = weightUnit(system);
  const w = (kg: number | undefined) =>
    kg === undefined ? undefined : `${displayWeight(kg, system)} ${wu}`;
  const signed = (kg: number | undefined) =>
    kg === undefined ? undefined : `${kg > 0 ? '+' : ''}${displayWeight(kg, system)} ${wu}`;
  const vol = (kg: number | undefined) =>
    kg === undefined ? undefined : `${displayWeight(kg, system, 0)} ${wu}`;
  const len = (cm: number) => `${displayLength(cm, system)} ${lengthUnit(system)}`;
  const set = (m: ExerciseMetrics) =>
    m.topSetWeightKg !== undefined
      ? `${w(m.topSetWeightKg)} × ${m.topSetReps ?? 0}`
      : m.maxReps !== undefined
        ? `${m.maxReps} reps`
        : m.maxDurationSec !== undefined
          ? `${m.maxDurationSec} s`
          : undefined;
  return { w, signed, vol, len, set };
}

const dateOf = (iso: string, tz: string) => localDateIn(tz, new Date(iso));

function recordSummary(r: ExerciseRecords, u: ReturnType<typeof units>, tz: string) {
  return {
    heaviestSet: r.heaviestSet
      ? `${u.w(r.heaviestSet.weightKg)} × ${r.heaviestSet.reps}`
      : undefined,
    bestSessionVolume: u.vol(r.bestSessionVolume?.volumeKg),
    maxRepsInSet: r.maxRepsInSet?.reps,
    longestSetSec: r.longestSet?.durationSec,
    lastPrDate: r.lastAchievedAt ? dateOf(r.lastAchievedAt, tz) : undefined,
  };
}

/** Build each requested section from pre-loaded data. All numbers come from shared/calc. */
export function buildSections(
  data: ContextData,
  wanted: ReadonlySet<Section>,
): Partial<Record<Section, unknown>> {
  const { user, today, sessions } = data;
  const tz = user.timezone;
  const u = units(user.unitSystem);
  const out: Partial<Record<Section, unknown>> = {};
  const within = (days: number) =>
    sessions.filter((s) => s.localDate >= addDays(today, -(days - 1)));

  if (wanted.has('profile'))
    out.profile = {
      today,
      goal: FITNESS_GOAL_LABELS[user.currentGoalType],
      experience: EXPERIENCE_LABELS[user.experienceLevel],
      targetWorkoutsPerWeek: user.workoutFrequency,
      diet:
        user.dietaryPreference === 'other'
          ? (text(user.dietaryPreferenceOther) ?? DIET_LABELS.other)
          : DIET_LABELS[user.dietaryPreference],
      units: user.unitSystem,
      ageBand: ageBand(currentYearIn(tz) - user.birthYear),
      height: u.len(user.heightCm),
      currentWeight: u.w(user.currentWeightKg),
      targetWeight: u.w(user.targetWeightKg),
    };

  if (wanted.has('snapshot')) {
    const last = sessions[0];
    out.snapshot = {
      workoutsLast30Days: within(30).length,
      lastWorkoutDate: last?.localDate ?? null,
      activeRoutines: data.routines?.length,
    };
  }

  if (wanted.has('recent_training')) {
    const recent = within(30);
    out.recent_training = {
      workoutsLast30Days: recent.length,
      totalVolume: u.vol(recent.reduce((a, s) => a + (s.summary?.totalVolumeKg ?? 0), 0)),
      workouts: recent.slice(0, 12).map((s) => ({
        date: s.localDate,
        routine: text(s.routine?.name),
        minutes: s.durationSec !== undefined ? Math.round(s.durationSec / 60) : undefined,
        exercises: s.summary?.exercisesPerformed,
        sets: s.summary?.completedSets,
        volume: u.vol(s.summary?.totalVolumeKg),
        newPrs: s.summary?.newPrs?.length || undefined,
      })),
    };
  }

  if (wanted.has('prs_recent') && data.records)
    out.prs_recent = [...data.records]
      .filter((r) => r.lastAchievedAt)
      .sort((a, b) => b.lastAchievedAt!.localeCompare(a.lastAchievedAt!))
      .slice(0, 8)
      .map((r) => ({ exercise: text(r.exerciseName), ...recordSummary(r, u, tz) }));

  if (wanted.has('consistency')) {
    const dates = sessions.map((s) => s.localDate);
    out.consistency = {
      last4Weeks: consistency(dates, user.workoutFrequency, 4, today),
      last8Weeks: consistency(dates, user.workoutFrequency, 8, today),
    };
  }

  if (wanted.has('schedule') && data.routines) {
    const days: Record<string, string> = {};
    for (const r of data.routines)
      for (const d of r.scheduledDays) days[WEEKDAY_LABELS[d].short] = text(r.name)!;
    out.schedule = { plannedDays: days, restDaysPlanned: 7 - Object.keys(days).length };
  }

  if (wanted.has('routines') && data.routines)
    out.routines = data.routines.slice(0, 6).map((r) => ({
      name: text(r.name),
      days: r.scheduledDays.map((d) => WEEKDAY_LABELS[d].short),
      exercises: r.exercises.slice(0, 10).map((e) => {
        const first = e.sets[0];
        const target = first?.weightKg !== undefined ? ` @ ${u.w(first.weightKg)}` : '';
        const reps = first?.reps ?? (first?.durationSec ? `${first.durationSec}s` : '?');
        return `${text(e.exerciseName)} (${MUSCLE_GROUP_LABELS[e.primaryMuscle]}): ${e.sets.length}×${reps}${target}`;
      }),
    }));

  if (wanted.has('muscle_balance')) {
    const sets = muscleBalance(within(28));
    out.muscle_balance = {
      setsPerMuscleLast4Weeks: Object.fromEntries(
        (Object.entries(sets) as [MuscleGroup, number][])
          .sort((a, b) => b[1] - a[1])
          .map(([m, n]) => [MUSCLE_GROUP_LABELS[m], n]),
      ),
    };
  }

  if (wanted.has('weight_trend')) {
    const entries = (data.progress ?? []).map((p) => ({ date: p.date, weightKg: p.weightKg }));
    const change = (days: number) =>
      progressStats(
        user,
        entries.filter((e) => e.date >= addDays(today, -(days - 1))),
      ).periodChangeKg;
    const stats = progressStats(user);
    out.weight_trend = {
      starting: `${u.w(stats.startingWeightKg)} on ${stats.startingWeightDate}`,
      current: `${u.w(stats.currentWeightKg)} on ${stats.currentWeightDate}`,
      target: u.w(stats.targetWeightKg),
      changeSinceStart: `${u.signed(stats.changeKg)} (${stats.changePct}%)`,
      toTarget: u.signed(stats.toTargetKg),
      change7Days: u.signed(change(7)),
      change30Days: u.signed(change(30)),
      change90Days: u.signed(change(90)),
      entriesLast90Days: entries.length,
    };
  }

  if (wanted.has('exercise_focus') && data.focus)
    out.exercise_focus = data.focus.map((f) => {
      const recent = [...f.history].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      const trend = strengthTrend(recent.filter((h) => h.localDate >= addDays(today, -27)));
      return {
        exercise: text(f.name),
        timesLogged: recent.length,
        lastSessions: recent.slice(0, 8).map((h) => ({
          date: h.localDate,
          topSet: u.set(h.metrics),
          sets: h.sets.length,
          volume: u.vol(h.metrics.volumeKg),
          reps: h.metrics.totalReps,
        })),
        records: f.records ? recordSummary(f.records, u, tz) : undefined,
        trend4Weeks: trend
          ? {
              sessions: trend.sessions,
              topSet:
                trend.firstTopSetKg !== undefined
                  ? `${u.w(trend.firstTopSetKg)} → ${u.w(trend.lastTopSetKg)} (${trend.topSetChangePct}%)`
                  : undefined,
              volume:
                trend.firstVolumeKg !== undefined
                  ? `${u.vol(trend.firstVolumeKg)} → ${u.vol(trend.lastVolumeKg)} (${trend.volumeChangePct}%)`
                  : undefined,
            }
          : 'not enough sessions in the last 4 weeks',
      };
    });

  return out;
}

/** Serialize sections, dropping the lowest-priority ones until the block fits the budget. */
export function serializeWithinBudget(
  sections: Partial<Record<Section, unknown>>,
  budget = CONTEXT_TOKEN_BUDGET,
): BuiltContext {
  const included = PRIORITY.filter((s) => sections[s] !== undefined);
  const render = (keys: Section[]) =>
    JSON.stringify(Object.fromEntries(keys.map((k) => [k, sections[k]])));
  let block = render(included);
  while (included.length > 1 && estimateTokens(block) > budget) {
    included.pop();
    block = render(included);
  }
  return { block, sections: included };
}

/** Targeted retrieval for the detected intent, then stats and serialization. */
export class ContextBuilder {
  constructor(private readonly sources: ContextSources) {}

  async build(
    userId: string,
    user: ContextUser,
    question: string,
    now = new Date(),
  ): Promise<BuiltContext> {
    const today = localDateIn(user.timezone, now);
    const catalog = await this.sources.exerciseCatalog(userId);
    const intent = detectIntent(question, catalog);
    const s = intent.sections;
    const needs = (...names: Section[]) => names.some((n) => s.has(n));

    const [sessions, routines, records, progress, focus] = await Promise.all([
      this.sources.completedSessions(userId, utcBounds(user.timezone, addDays(today, -55), today)),
      needs('routines', 'schedule', 'snapshot') ? this.sources.activeRoutines(userId) : undefined,
      needs('prs_recent', 'exercise_focus') ? this.sources.records(userId) : undefined,
      needs('weight_trend') ? this.sources.progress(userId, addDays(today, -89), today) : undefined,
      Promise.all(
        intent.exerciseIds.map(async (id) => ({
          exerciseId: id,
          name: catalog.find((e) => e.exerciseId === id)!.name,
          history: await this.sources.exerciseHistory(userId, id),
        })),
      ),
    ]);

    const data: ContextData = {
      today,
      user,
      sessions: [...sessions].sort((a, b) =>
        (b.completedAt ?? '').localeCompare(a.completedAt ?? ''),
      ),
      routines,
      records,
      progress,
      focus: focus.map((f) => ({
        ...f,
        records: records?.find((r) => r.exerciseId === f.exerciseId),
      })),
    };
    return serializeWithinBudget(buildSections(data, s));
  }
}
