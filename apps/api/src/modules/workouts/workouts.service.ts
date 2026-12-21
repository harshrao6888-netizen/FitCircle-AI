import {
  exerciseMetrics,
  performedSets,
  RANGES,
  workoutSummary,
  type ActiveWorkout,
  type workoutExerciseInputSchema,
  type ApiErrorDetail,
  type PreviousPerformance,
  type HistoryQuery,
  type WorkoutExercise,
  type WorkoutListItem,
  type WorkoutSession,
  type WorkoutSet,
} from '@fitcircle/shared';
import { ulid } from 'ulid';
import type { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { AppError } from '../../utils/errors';
import { localDateIn, utcBounds } from '../../utils/time';
import type { ExercisesService } from '../exercises/exercises.service';
import type { RecordsService } from '../records/records.service';
import type { RoutinesService } from '../routines/routines.service';
import type { WorkoutsRepository } from './workouts.repository';
import type { HistoryItem, SessionItem } from './workouts.types';

type ExerciseInput = z.output<typeof workoutExerciseInputSchema>;

export interface WorkoutUpdate {
  expectedVersion: number;
  exercises: ExerciseInput[];
  notes?: string | null;
}

const toSession = ({ userId: _u, ...s }: SessionItem): WorkoutSession => s;

/** Drop undefined keys so stored items and API responses stay tidy. */
const compact = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Allowance for a phone clock slightly ahead of the server's. */
const CLOCK_SKEW_MS = 60_000;

const versionConflict = () =>
  new AppError(
    'VERSION_CONFLICT',
    409,
    'This workout was saved from another device. Reload to continue.',
  );

/**
 * History items for a completed session: one per exercise ID (an exercise added twice is
 * merged), completed sets only. Deterministic, so edit and delete can derive the same keys.
 */
export function historyItems(userId: string, s: WorkoutSession): HistoryItem[] {
  if (!s.completedAt) return [];
  const byExercise = new Map<string, HistoryItem>();
  for (const e of s.exercises) {
    const done = performedSets(e, e.snapshot.trackingType);
    if (!done.length) continue;
    const item = byExercise.get(e.exerciseId) ?? {
      userId,
      historyKey: `${e.exerciseId}#${s.completedAt}#${s.sessionId}`,
      exerciseId: e.exerciseId,
      sessionId: s.sessionId,
      completedAt: s.completedAt,
      localDate: s.localDate,
      exerciseName: e.snapshot.name,
      trackingType: e.snapshot.trackingType,
      sets: [],
      metrics: {},
    };
    item.sets.push(
      ...done.map((d) =>
        compact({ weightKg: d.weightKg, reps: d.reps, durationSec: d.durationSec }),
      ),
    );
    byExercise.set(e.exerciseId, item);
  }
  return [...byExercise.values()].map((h) => ({
    ...h,
    metrics: compact(
      exerciseMetrics(
        h.trackingType,
        h.sets.map((x) => ({ ...x, completed: true })),
      ),
    ),
  }));
}

export class WorkoutsService {
  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly exercises: ExercisesService,
    private readonly routines: RoutinesService,
    private readonly records: RecordsService,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private async getItem(userId: string, sessionId: string): Promise<SessionItem> {
    const item = await this.repo.get(userId, sessionId);
    if (!item) throw AppError.notFound('Workout');
    return item;
  }

  async get(userId: string, sessionId: string): Promise<WorkoutSession> {
    const item = await this.getItem(userId, sessionId);
    return toSession(item.derivedState === 'pending' ? await this.finalize(userId, item) : item);
  }

  /**
   * Recompute PRs for the workout's exercises (plus `alsoExerciseIds`) and store the records this
   * workout set. Failures leave `derivedState: 'pending'`, repaired on the next read.
   */
  private async finalize(
    userId: string,
    item: SessionItem,
    alsoExerciseIds: string[] = [],
  ): Promise<SessionItem> {
    try {
      const ids = [...item.exercises.map((e) => e.exerciseId), ...alsoExerciseIds];
      const histories = await this.records.recompute(userId, ids);
      const newPrs = this.records.sessionRecords(item, histories);
      if (!(await this.repo.setDerived(userId, item, newPrs))) return item;
      return { ...item, derivedState: 'ok', summary: item.summary && { ...item.summary, newPrs } };
    } catch {
      return item;
    }
  }

  /** Completed workouts, newest first, filtered by local dates (cursor paginated). */
  async list(
    userId: string,
    q: HistoryQuery,
  ): Promise<{ items: WorkoutListItem[]; nextCursor?: string }> {
    const state = await this.repo.getUserState(userId);
    const startKey = decodeCursor(q.cursor, { name: 'userId', value: userId }, [
      'userId',
      'sessionId',
      'completedAt',
    ]);
    const page = await this.repo.listCompleted(
      userId,
      utcBounds(state?.timezone ?? 'UTC', q.from, q.to),
      q.limit,
      startKey,
    );
    return {
      items: page.items.map((s) =>
        compact({
          sessionId: s.sessionId,
          routine: s.routine,
          startedAt: s.startedAt,
          completedAt: s.completedAt!,
          localDate: s.localDate,
          durationSec: s.durationSec,
          summary: s.summary,
          exerciseNames: s.exercises.filter((e) => !e.skipped).map((e) => e.snapshot.name),
        }),
      ),
      nextCursor: encodeCursor(page.lastKey),
    };
  }

  /** Last completed performance for each exercise in the session (parallel, ≤ 30 queries). */
  private async previousPerformance(userId: string, s: WorkoutSession) {
    const ids = [...new Set(s.exercises.map((e) => e.exerciseId))];
    const latest = await Promise.all(ids.map((id) => this.repo.latestHistory(userId, id)));
    const out: Record<string, PreviousPerformance> = {};
    for (const h of latest) {
      if (h) {
        out[h.exerciseId] = {
          sessionId: h.sessionId,
          completedAt: h.completedAt,
          localDate: h.localDate,
          sets: h.sets,
        };
      }
    }
    return out;
  }

  private async withPrevious(userId: string, item: SessionItem): Promise<ActiveWorkout> {
    const session = toSession(item);
    return { session, previousPerformance: await this.previousPerformance(userId, session) };
  }

  async active(userId: string): Promise<ActiveWorkout | null> {
    const state = await this.repo.getUserState(userId);
    if (!state?.activeSessionId) return null;
    const item = await this.repo.get(userId, state.activeSessionId);
    if (!item || item.status !== 'in_progress') {
      await this.repo.clearActivePointer(userId, state.activeSessionId);
      return null;
    }
    return this.withPrevious(userId, item);
  }

  /** Start from a routine (targets pre-filled) or empty. One active session per user. */
  async start(userId: string, routineId?: string): Promise<ActiveWorkout> {
    const state = await this.repo.getUserState(userId);
    if (!state) throw new AppError('INVALID_STATE', 409, 'Finish setting up your profile first');

    const now = this.clock();
    const iso = now.toISOString();
    let exercises: WorkoutExercise[] = [];
    let routine: WorkoutSession['routine'];
    if (routineId) {
      const r = await this.routines.get(userId, routineId);
      if (r.status !== 'active')
        throw new AppError('INVALID_STATE', 409, 'Archived routines cannot be started');
      routine = { routineId: r.routineId, name: r.name };
      const resolved = await this.exercises.resolveMany(
        userId,
        r.exercises.map((e) => e.exerciseId),
      );
      exercises = r.exercises.map((e, i) => {
        const ex = resolved.get(e.exerciseId);
        return compact({
          entryId: ulid(),
          exerciseId: e.exerciseId,
          order: i,
          skipped: false,
          restSec: e.restSec,
          snapshot: {
            name: ex?.name ?? e.exerciseName,
            trackingType: ex?.trackingType ?? e.trackingType,
            primaryMuscle: ex?.primaryMuscle ?? e.primaryMuscle,
            equipment: ex?.equipment ?? 'other',
          },
          sets: e.sets.map((t): WorkoutSet =>
            compact({
              setId: ulid(),
              completed: false,
              weightKg: t.weightKg,
              reps: t.reps,
              durationSec: t.durationSec,
              target: compact({ reps: t.reps, weightKg: t.weightKg, durationSec: t.durationSec }),
            }),
          ),
        });
      });
    }

    const item: SessionItem = compact({
      userId,
      sessionId: ulid(now.getTime()),
      status: 'in_progress' as const,
      routine,
      startedAt: iso,
      localDate: localDateIn(state.timezone, now),
      exercises,
      version: 1,
      createdAt: iso,
      updatedAt: iso,
    });

    if (await this.repo.start(userId, item)) return this.withPrevious(userId, item);

    // The slot is taken. Repair a stale pointer once; otherwise report the active session.
    const latest = await this.repo.getUserState(userId);
    const activeId = latest?.activeSessionId;
    if (activeId) {
      const active = await this.repo.get(userId, activeId);
      if (active?.status === 'in_progress') {
        throw new AppError('ACTIVE_WORKOUT_EXISTS', 409, 'You already have a workout in progress', [
          { path: 'activeSessionId', message: activeId },
        ]);
      }
      await this.repo.clearActivePointer(userId, activeId);
      if (await this.repo.start(userId, item)) return this.withPrevious(userId, item);
    }
    throw new AppError('CONFLICT', 409, 'Could not start the workout, please try again');
  }

  /** Validate exercises and sets, and attach server-side snapshots. */
  private async buildExercises(
    userId: string,
    inputs: ExerciseInput[],
    previous: WorkoutExercise[],
  ): Promise<WorkoutExercise[]> {
    const prevByEntry = new Map(previous.map((e) => [e.entryId, e]));
    const alreadyInSession = new Set(previous.map((e) => e.exerciseId));
    const toResolve = inputs
      .filter((i) => prevByEntry.get(i.entryId)?.exerciseId !== i.exerciseId)
      .map((i) => i.exerciseId);
    const resolved = toResolve.length
      ? await this.exercises.resolveMany(userId, toResolve)
      : new Map();

    const errors: ApiErrorDetail[] = [];
    const entryIds = new Set<string>();
    const setIds = new Set<string>();
    const out = inputs.map((input, i): WorkoutExercise | null => {
      const path = `exercises.${i}`;
      if (entryIds.has(input.entryId))
        errors.push({ path: `${path}.entryId`, message: 'Duplicate entry ID' });
      entryIds.add(input.entryId);

      const prev = prevByEntry.get(input.entryId);
      let snapshot: WorkoutExercise['snapshot'];
      if (prev && prev.exerciseId === input.exerciseId) {
        snapshot = prev.snapshot;
      } else {
        const ex = resolved.get(input.exerciseId);
        if (!ex) {
          errors.push({ path: `${path}.exerciseId`, message: 'Exercise not found' });
          return null;
        }
        if (ex.archived && !alreadyInSession.has(ex.exerciseId)) {
          errors.push({ path: `${path}.exerciseId`, message: 'This exercise has been archived' });
          return null;
        }
        snapshot = {
          name: ex.name,
          trackingType: ex.trackingType,
          primaryMuscle: ex.primaryMuscle,
          equipment: ex.equipment,
        };
      }

      input.sets.forEach((s, j) => {
        const p = `${path}.sets.${j}`;
        if (setIds.has(s.setId)) errors.push({ path: `${p}.setId`, message: 'Duplicate set ID' });
        setIds.add(s.setId);
        if (snapshot.trackingType === 'duration') {
          if (s.reps !== undefined)
            errors.push({ path: `${p}.reps`, message: 'Not used for timed exercises' });
          if (s.weightKg !== undefined)
            errors.push({ path: `${p}.weightKg`, message: 'Not used for timed exercises' });
        } else if (s.durationSec !== undefined) {
          errors.push({ path: `${p}.durationSec`, message: 'Not used for rep-based exercises' });
        }
      });

      return compact({
        entryId: input.entryId,
        exerciseId: input.exerciseId,
        order: i,
        skipped: input.skipped,
        notes: input.notes || undefined,
        restSec: input.restSec,
        snapshot,
        sets: input.sets.map((s) => compact({ ...s, target: s.target && compact(s.target) })),
      });
    });
    if (errors.length) throw new AppError('VALIDATION_ERROR', 400, 'Invalid workout data', errors);
    return out as WorkoutExercise[];
  }

  /** Autosave an in-progress session, or edit a completed one (history is replaced). */
  async update(userId: string, sessionId: string, input: WorkoutUpdate): Promise<WorkoutSession> {
    const current = await this.getItem(userId, sessionId);
    if (current.status === 'discarded')
      throw new AppError('INVALID_STATE', 409, 'Discarded workouts cannot be edited');
    if (current.version !== input.expectedVersion) throw versionConflict();

    const next: SessionItem = compact({
      ...current,
      exercises: await this.buildExercises(userId, input.exercises, current.exercises),
      notes: input.notes === undefined ? current.notes : input.notes || undefined,
      version: current.version + 1,
      updatedAt: this.clock().toISOString(),
    });

    if (current.status === 'in_progress') {
      if (!(await this.repo.saveInProgress(userId, next, current.version))) {
        const fresh = await this.getItem(userId, sessionId);
        throw fresh.status === 'in_progress'
          ? versionConflict()
          : new AppError('INVALID_STATE', 409, 'This workout is no longer in progress');
      }
      return toSession(next);
    }

    next.summary = workoutSummary(next.exercises);
    next.derivedState = 'pending';
    if (!next.summary.completedSets) {
      throw new AppError(
        'INVALID_STATE',
        409,
        'A completed workout needs at least one completed set. Delete it instead.',
      );
    }
    const history = historyItems(userId, next);
    const keep = new Set(history.map((h) => h.historyKey));
    const stale = historyItems(userId, current)
      .map((h) => h.historyKey)
      .filter((k) => !keep.has(k));
    if (!(await this.repo.replaceCompleted(userId, next, current.version, history, stale)))
      throw versionConflict();
    // Removed exercises need their PRs recomputed too.
    return toSession(
      await this.finalize(
        userId,
        next,
        current.exercises.map((e) => e.exerciseId),
      ),
    );
  }

  /** Idempotent: completing an already completed workout returns it unchanged. */
  async complete(
    userId: string,
    sessionId: string,
    expectedVersion?: number,
    times?: { startedAt: string; completedAt: string },
  ): Promise<WorkoutSession> {
    const current = await this.getItem(userId, sessionId);
    if (current.status === 'completed')
      return toSession(
        current.derivedState === 'pending' ? await this.finalize(userId, current) : current,
      );
    if (current.status === 'discarded')
      throw new AppError('INVALID_STATE', 409, 'This workout was discarded');
    if (expectedVersion !== undefined && expectedVersion !== current.version)
      throw versionConflict();

    const summary = workoutSummary(current.exercises);
    if (!summary.completedSets) {
      throw new AppError(
        'INVALID_STATE',
        409,
        'Complete at least one set before finishing, or discard the workout',
      );
    }
    const now = this.clock();
    const logged = times && (await this.loggedTimes(userId, times, now));
    const startedAt = logged?.startedAt ?? current.startedAt;
    const completedAt = logged?.completedAt ?? now.toISOString();
    const elapsed = Math.floor((Date.parse(completedAt) - Date.parse(startedAt)) / 1000);
    const next: SessionItem = {
      ...current,
      status: 'completed',
      startedAt,
      completedAt,
      localDate: logged?.localDate ?? current.localDate,
      durationSec: Math.max(0, Math.min(RANGES.durationSec.max, elapsed)),
      summary,
      derivedState: 'pending',
      version: current.version + 1,
      updatedAt: now.toISOString(),
    };
    if (await this.repo.complete(userId, next, current.version, historyItems(userId, next)))
      return toSession(await this.finalize(userId, next));

    // Lost a race: if another request completed it, return that result.
    const fresh = await this.getItem(userId, sessionId);
    if (fresh.status === 'completed')
      return toSession(
        fresh.derivedState === 'pending' ? await this.finalize(userId, fresh) : fresh,
      );
    if (fresh.version !== current.version) throw versionConflict();
    throw new AppError('CONFLICT', 409, 'Could not finish the workout, please try again');
  }

  /**
   * Checks times given for a workout logged after training: both today in the user's timezone,
   * start before finish, finish not in the future. The workout then counts for today.
   */
  private async loggedTimes(
    userId: string,
    times: { startedAt: string; completedAt: string },
    now: Date,
  ): Promise<{ startedAt: string; completedAt: string; localDate: string }> {
    const timezone = (await this.repo.getUserState(userId))?.timezone ?? 'UTC';
    const today = localDateIn(timezone, now);
    const start = new Date(times.startedAt);
    const end = new Date(times.completedAt);
    const errors: { path: string; message: string }[] = [];
    if (start.getTime() >= end.getTime())
      errors.push({ path: 'startedAt', message: 'Must be before the finish time' });
    if (end.getTime() > now.getTime() + CLOCK_SKEW_MS)
      errors.push({ path: 'completedAt', message: "Can't be in the future" });
    if (localDateIn(timezone, start) !== today)
      errors.push({ path: 'startedAt', message: 'Must be today' });
    if (localDateIn(timezone, end) !== today)
      errors.push({ path: 'completedAt', message: 'Must be today' });
    if (errors.length) throw new AppError('VALIDATION_ERROR', 400, 'Invalid workout times', errors);
    return { startedAt: start.toISOString(), completedAt: end.toISOString(), localDate: today };
  }

  async discard(userId: string, sessionId: string): Promise<void> {
    const current = await this.getItem(userId, sessionId);
    if (current.status === 'discarded') return;
    if (current.status === 'completed')
      throw new AppError('INVALID_STATE', 409, 'Completed workouts can be deleted, not discarded');
    if (!(await this.repo.discard(userId, sessionId, this.clock().toISOString()))) {
      const fresh = await this.getItem(userId, sessionId);
      if (fresh.status !== 'discarded')
        throw new AppError('CONFLICT', 409, 'Could not discard the workout, please try again');
    }
  }

  async delete(userId: string, sessionId: string): Promise<void> {
    const current = await this.getItem(userId, sessionId);
    if (current.status === 'in_progress')
      throw new AppError('INVALID_STATE', 409, 'Discard the workout in progress instead');
    const keys = historyItems(userId, current).map((h) => h.historyKey);
    if (!(await this.repo.delete(userId, sessionId, keys))) throw AppError.notFound('Workout');
    if (keys.length) {
      // Best effort: PRs from this workout must go. A failure is fixed by the next recompute.
      await this.records
        .recompute(
          userId,
          current.exercises.map((e) => e.exerciseId),
        )
        .catch(() => undefined);
    }
  }
}
