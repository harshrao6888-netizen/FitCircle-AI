import {
  SYSTEM_OWNER_ID,
  LIMITS,
  type Exercise,
  type ExerciseCreateInput,
  type ExerciseListQuery,
  type ExerciseUpdateInput,
} from '@fitcircle/shared';
import { ulid } from 'ulid';
import { AppError } from '../../utils/errors';
import type { ExercisesRepository } from './exercises.repository';
import type { ExerciseItem } from './exercises.types';

const SYSTEM_CACHE_TTL_MS = 5 * 60 * 1000;

export function toExercise(item: ExerciseItem): Exercise {
  const { ownerId, nameLower: _n, ...rest } = item;
  return { ...rest, isCustom: ownerId !== SYSTEM_OWNER_ID };
}

export const isSystemId = (id: string) => id.startsWith('sys_');

/** Callers that need to check whether an exercise is used by a routine (avoids a module cycle). */
export type RoutineUsageCheck = (userId: string, exerciseId: string) => Promise<boolean>;

export class ExercisesService {
  private systemCache?: { items: ExerciseItem[]; expires: number };

  constructor(
    private readonly repo: ExercisesRepository,
    private readonly usedInRoutine: RoutineUsageCheck = async () => false,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** System exercises change only when the seed runs, so cache them briefly in memory. */
  async systemExercises(): Promise<ExerciseItem[]> {
    const now = this.clock().getTime();
    if (!this.systemCache || this.systemCache.expires < now) {
      this.systemCache = {
        items: await this.repo.listSystem(),
        expires: now + SYSTEM_CACHE_TTL_MS,
      };
    }
    return this.systemCache.items;
  }

  async list(userId: string, query: ExerciseListQuery): Promise<Exercise[]> {
    const [system, custom] = await Promise.all([
      query.owner === 'mine' ? [] : this.systemExercises(),
      query.owner === 'system' ? [] : this.repo.listCustom(userId),
    ]);
    const q = query.q?.toLowerCase();
    return [...custom.filter((e) => !e.archived), ...system]
      .filter((e) => !query.muscle || e.primaryMuscle === query.muscle)
      .filter((e) => !q || e.nameLower.includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(toExercise);
  }

  /** System exercise, or the user's own custom one (archived included). 404 otherwise. */
  async getItem(userId: string, exerciseId: string): Promise<ExerciseItem> {
    const item = isSystemId(exerciseId)
      ? (await this.systemExercises()).find((e) => e.exerciseId === exerciseId)
      : await this.repo.get(userId, exerciseId);
    if (!item) throw AppError.notFound('Exercise');
    return item;
  }

  async get(userId: string, exerciseId: string): Promise<Exercise> {
    return toExercise(await this.getItem(userId, exerciseId));
  }

  /** Resolve many IDs the user may reference (system + own custom). Unknown IDs are omitted. */
  async resolveMany(userId: string, exerciseIds: string[]): Promise<Map<string, ExerciseItem>> {
    const system = await this.systemExercises();
    const customIds = exerciseIds.filter((id) => !isSystemId(id));
    const custom = customIds.length ? await this.repo.getCustomMany(userId, customIds) : [];
    const byId = new Map<string, ExerciseItem>();
    for (const e of [...system, ...custom]) byId.set(e.exerciseId, e);
    return new Map(exerciseIds.filter((id) => byId.has(id)).map((id) => [id, byId.get(id)!]));
  }

  async create(userId: string, input: ExerciseCreateInput): Promise<Exercise> {
    const existing = await this.repo.listCustom(userId);
    if (existing.filter((e) => !e.archived).length >= LIMITS.customExercises) {
      throw new AppError(
        'CONFLICT',
        409,
        `You can have up to ${LIMITS.customExercises} custom exercises`,
      );
    }
    const now = this.clock();
    const iso = now.toISOString();
    const item: ExerciseItem = {
      ownerId: userId,
      exerciseId: `usr_${ulid(now.getTime())}`,
      name: input.name,
      nameLower: input.name.toLowerCase(),
      primaryMuscle: input.primaryMuscle,
      secondaryMuscles: (input.secondaryMuscles ?? []).filter((m) => m !== input.primaryMuscle),
      equipment: input.equipment,
      instructions: input.instructions ?? '',
      trackingType: input.trackingType,
      createdAt: iso,
      updatedAt: iso,
    };
    await this.repo.create(item);
    return toExercise(item);
  }

  private async getOwnCustom(userId: string, exerciseId: string): Promise<ExerciseItem> {
    if (isSystemId(exerciseId)) {
      throw new AppError(
        'FORBIDDEN',
        403,
        'Library exercises cannot be changed. Create a custom exercise instead.',
      );
    }
    const item = await this.repo.get(userId, exerciseId);
    if (!item) throw AppError.notFound('Exercise');
    return item;
  }

  async update(userId: string, exerciseId: string, input: ExerciseUpdateInput): Promise<Exercise> {
    const current = await this.getOwnCustom(userId, exerciseId);
    if (current.archived)
      throw new AppError('INVALID_STATE', 409, 'Archived exercises cannot be edited');
    if (input.trackingType && input.trackingType !== current.trackingType) {
      // Changing how an exercise is measured would make existing plans and history inconsistent.
      if (
        (await this.repo.hasHistory(userId, exerciseId)) ||
        (await this.usedInRoutine(userId, exerciseId))
      ) {
        throw new AppError(
          'INVALID_STATE',
          409,
          'Tracking type cannot change once the exercise is used in a routine or workout',
        );
      }
    }
    const primary = input.primaryMuscle ?? current.primaryMuscle;
    const fields: Record<string, unknown> = { ...input, updatedAt: this.clock().toISOString() };
    if (input.name) fields.nameLower = input.name.toLowerCase();
    if (input.secondaryMuscles || input.primaryMuscle) {
      fields.secondaryMuscles = (input.secondaryMuscles ?? current.secondaryMuscles).filter(
        (m) => m !== primary,
      );
    }
    return toExercise(await this.repo.update(userId, exerciseId, fields));
  }

  /** Custom exercises are archived, not deleted, so routines and history keep their references. */
  async archive(userId: string, exerciseId: string): Promise<void> {
    const current = await this.getOwnCustom(userId, exerciseId);
    if (current.archived) return;
    await this.repo.update(userId, exerciseId, {
      archived: true,
      updatedAt: this.clock().toISOString(),
    });
  }
}
