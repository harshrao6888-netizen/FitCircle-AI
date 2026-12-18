import {
  LIMITS,
  routineExerciseInputSchema,
  type ApiErrorDetail,
  type Routine,
  type RoutineExercise,
  type Weekday,
} from '@fitcircle/shared';
import { ulid } from 'ulid';
import type { z } from 'zod';
import { AppError } from '../../utils/errors';
import type { ExercisesService } from '../exercises/exercises.service';
import type { RoutinesRepository } from './routines.repository';
import type { RoutineItem, ScheduleRelease } from './routines.types';

type EntryInput = z.output<typeof routineExerciseInputSchema>;

export interface RoutineCreate {
  name: string;
  description?: string;
  scheduledDays: Weekday[];
  exercises: EntryInput[];
}

export interface RoutineUpdate {
  expectedVersion: number;
  name?: string;
  description?: string | null;
  scheduledDays?: Weekday[];
  exercises?: EntryInput[];
}

const toRoutine = ({ userId: _u, ...r }: RoutineItem): Routine => r;

/** Which per-set target fields each tracking type requires and allows. */
function checkTargets(
  e: EntryInput,
  trackingType: RoutineExercise['trackingType'],
  path: string,
): ApiErrorDetail[] {
  const errors: ApiErrorDetail[] = [];
  e.sets.forEach((set, j) => {
    const p = `${path}.sets.${j}`;
    if (trackingType === 'duration') {
      if (set.durationSec === undefined)
        errors.push({ path: `${p}.durationSec`, message: 'Set a duration' });
      if (set.reps !== undefined)
        errors.push({ path: `${p}.reps`, message: 'Not used for timed exercises' });
      if (set.weightKg !== undefined)
        errors.push({ path: `${p}.weightKg`, message: 'Not used for timed exercises' });
    } else {
      if (set.reps === undefined)
        errors.push({ path: `${p}.reps`, message: 'Set the number of reps' });
      if (set.durationSec !== undefined)
        errors.push({ path: `${p}.durationSec`, message: 'Not used for rep-based exercises' });
    }
  });
  return errors;
}

export class RoutinesService {
  constructor(
    private readonly repo: RoutinesRepository,
    private readonly exercises: ExercisesService,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(userId: string, status: Routine['status']): Promise<Routine[]> {
    return (await this.repo.list(userId))
      .filter((r) => r.status === status)
      .sort(
        (a, b) =>
          (a.scheduledDays[0] ?? 8) - (b.scheduledDays[0] ?? 8) || a.name.localeCompare(b.name),
      )
      .map(toRoutine);
  }

  private async getItem(userId: string, routineId: string): Promise<RoutineItem> {
    const item = await this.repo.get(userId, routineId);
    if (!item) throw AppError.notFound('Routine');
    return item;
  }

  async get(userId: string, routineId: string): Promise<Routine> {
    return toRoutine(await this.getItem(userId, routineId));
  }

  /** Validate referenced exercises and build snapshot entries in the given order. */
  private async buildEntries(
    userId: string,
    inputs: EntryInput[],
    previous: RoutineExercise[] = [],
  ) {
    const resolved = await this.exercises.resolveMany(
      userId,
      inputs.map((e) => e.exerciseId),
    );
    const previouslyUsed = new Set(previous.map((e) => e.exerciseId));
    const errors: ApiErrorDetail[] = [];
    const seen = new Set<string>();

    const entries = inputs.map((input, i): RoutineExercise | null => {
      const path = `exercises.${i}`;
      const ex = resolved.get(input.exerciseId);
      if (!ex) {
        errors.push({ path: `${path}.exerciseId`, message: 'Exercise not found' });
        return null;
      }
      if (ex.archived && !previouslyUsed.has(ex.exerciseId)) {
        errors.push({ path: `${path}.exerciseId`, message: 'This exercise has been archived' });
        return null;
      }
      errors.push(...checkTargets(input, ex.trackingType, path));
      let entryId = input.entryId && !seen.has(input.entryId) ? input.entryId : ulid();
      while (seen.has(entryId)) entryId = ulid();
      seen.add(entryId);
      return {
        entryId,
        exerciseId: ex.exerciseId,
        exerciseName: ex.name,
        trackingType: ex.trackingType,
        primaryMuscle: ex.primaryMuscle,
        order: i,
        sets: input.sets.map((t) => ({
          reps: t.reps,
          weightKg: t.weightKg,
          durationSec: t.durationSec,
        })),
        restSec: input.restSec,
      };
    });
    if (errors.length)
      throw new AppError('VALIDATION_ERROR', 400, 'Invalid routine exercises', errors);
    return entries as RoutineExercise[];
  }

  /** Other active routines that hold any of `days` and must release them. */
  private releasesFor(all: RoutineItem[], routineId: string, days: Weekday[]): ScheduleRelease[] {
    const wanted = new Set(days);
    return all
      .filter(
        (r) =>
          r.routineId !== routineId &&
          r.status === 'active' &&
          r.scheduledDays.some((d) => wanted.has(d)),
      )
      .map((r) => ({
        routineId: r.routineId,
        version: r.version,
        scheduledDays: r.scheduledDays.filter((d) => !wanted.has(d)),
      }));
  }

  async create(userId: string, input: RoutineCreate): Promise<Routine> {
    const all = await this.repo.list(userId);
    if (all.filter((r) => r.status === 'active').length >= LIMITS.activeRoutines) {
      throw new AppError(
        'CONFLICT',
        409,
        `You can have up to ${LIMITS.activeRoutines} active routines`,
      );
    }
    const now = this.clock();
    const iso = now.toISOString();
    const item: RoutineItem = {
      userId,
      routineId: ulid(now.getTime()),
      name: input.name,
      description: input.description || undefined,
      status: 'active',
      scheduledDays: input.scheduledDays,
      exercises: await this.buildEntries(userId, input.exercises),
      version: 1,
      createdAt: iso,
      updatedAt: iso,
    };
    await this.repo.save(
      item,
      null,
      this.releasesFor(all, item.routineId, item.scheduledDays),
      iso,
    );
    return toRoutine(item);
  }

  async update(userId: string, routineId: string, input: RoutineUpdate): Promise<Routine> {
    const all = await this.repo.list(userId);
    const current = all.find((r) => r.routineId === routineId);
    if (!current) throw AppError.notFound('Routine');
    if (current.status !== 'active')
      throw new AppError('INVALID_STATE', 409, 'Archived routines cannot be edited');
    if (current.version !== input.expectedVersion) {
      throw new AppError(
        'VERSION_CONFLICT',
        409,
        'This routine was changed elsewhere. Reload and try again.',
      );
    }
    const iso = this.clock().toISOString();
    const description =
      input.description === undefined ? current.description : input.description || undefined;
    const next: RoutineItem = {
      ...current,
      name: input.name ?? current.name,
      description,
      scheduledDays: input.scheduledDays ?? current.scheduledDays,
      exercises: input.exercises
        ? await this.buildEntries(userId, input.exercises, current.exercises)
        : current.exercises,
      version: current.version + 1,
      updatedAt: iso,
    };
    const releases = input.scheduledDays
      ? this.releasesFor(all, routineId, next.scheduledDays)
      : [];
    await this.repo.save(next, input.expectedVersion, releases, iso);
    return toRoutine(next);
  }

  /** "Delete" archives: completed workouts keep their own snapshot of the routine. */
  async archive(userId: string, routineId: string): Promise<void> {
    const current = await this.getItem(userId, routineId);
    if (current.status === 'archived') return;
    await this.repo.archive(userId, routineId, this.clock().toISOString());
  }

  async duplicate(userId: string, routineId: string, name?: string): Promise<Routine> {
    const source = await this.getItem(userId, routineId);
    const copyName = name ?? `${source.name} (copy)`.slice(0, LIMITS.nameMaxChars);
    return this.create(userId, {
      name: copyName,
      description: source.description,
      scheduledDays: [],
      exercises: source.exercises.map((e) =>
        routineExerciseInputSchema.parse({
          exerciseId: e.exerciseId,
          sets: e.sets,
          restSec: e.restSec,
        }),
      ),
    });
  }
}
