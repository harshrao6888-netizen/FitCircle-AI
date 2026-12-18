import {
  progressStats,
  rangeStart,
  type ProgressEntry,
  type ProgressList,
  type ProgressRange,
} from '@fitcircle/shared';
import { AppError } from '../../utils/errors';
import { localDateIn } from '../../utils/time';
import type { ProgressRepository } from './progress.repository';
import type { ProgressItem, UserWeights } from './progress.types';

export interface ProgressCreate {
  date: string;
  weightKg: number;
  chestCm?: number;
  waistCm?: number;
  armCm?: number;
  notes?: string;
}

export interface ProgressUpdate {
  weightKg?: number;
  chestCm?: number | null;
  waistCm?: number | null;
  armCm?: number | null;
  notes?: string | null;
}

const toEntry = ({ userId: _u, ...e }: ProgressItem): ProgressEntry => e;
const compact = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export class ProgressService {
  constructor(
    private readonly repo: ProgressRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private async user(userId: string): Promise<UserWeights> {
    const u = await this.repo.getUserWeights(userId);
    if (!u) throw new AppError('INVALID_STATE', 409, 'Finish setting up your profile first');
    return u;
  }

  private async getItem(userId: string, date: string): Promise<ProgressItem> {
    const item = await this.repo.get(userId, date);
    if (!item) throw AppError.notFound('Progress entry');
    return item;
  }

  async list(
    userId: string,
    q: { range: ProgressRange; from?: string; to?: string },
  ): Promise<ProgressList> {
    const u = await this.user(userId);
    const today = localDateIn(u.timezone, this.clock());
    const to = q.to ?? today;
    const from = q.from ?? rangeStart(q.range, to);
    const entries = (await this.repo.list(userId, to, from)).map(toEntry);
    return {
      entries,
      stats: progressStats(u, entries),
      ...(from ? { from } : {}),
      to,
    };
  }

  async create(userId: string, input: ProgressCreate): Promise<ProgressEntry> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const u = await this.user(userId);
      if (input.date > localDateIn(u.timezone, this.clock())) {
        throw new AppError('VALIDATION_ERROR', 400, "The date can't be in the future", [
          { path: 'date', message: "The date can't be in the future" },
        ]);
      }
      const iso = this.clock().toISOString();
      const item: ProgressItem = compact({
        userId,
        ...input,
        notes: input.notes || undefined,
        createdAt: iso,
        updatedAt: iso,
      });
      const result = await this.repo.create(userId, item, input.date >= u.currentWeightDate);
      if (result === 'ok') return toEntry(item);
      if (result === 'exists')
        throw new AppError(
          'CONFLICT',
          409,
          'There is already an entry for this date. Edit it instead.',
        );
      // 'stale': the current weight moved meanwhile; re-read and retry once.
    }
    throw new AppError('CONFLICT', 409, 'Please try again');
  }

  async update(userId: string, date: string, input: ProgressUpdate): Promise<ProgressEntry> {
    const [u] = await Promise.all([this.user(userId), this.getItem(userId, date)]);
    const iso = this.clock().toISOString();
    const notes = input.notes === undefined ? undefined : input.notes || null;
    const holdsCurrent = input.weightKg !== undefined && date === u.currentWeightDate;
    const ok = await this.repo.update(
      userId,
      date,
      { ...input, notes, updatedAt: iso },
      holdsCurrent ? input.weightKg : undefined,
      iso,
    );
    if (!ok) throw new AppError('CONFLICT', 409, 'The entry changed, please try again');
    return toEntry(await this.getItem(userId, date));
  }

  /** Delete; if it held the current weight, fall back to the newest remaining point. */
  async delete(userId: string, date: string): Promise<void> {
    const u = await this.user(userId);
    if (!(await this.repo.delete(userId, date))) throw AppError.notFound('Progress entry');
    if (date !== u.currentWeightDate) return;
    const latest = await this.repo.latest(userId);
    const fallback =
      latest && latest.date >= u.startingWeightDate
        ? { weightKg: latest.weightKg, date: latest.date }
        : { weightKg: u.startingWeightKg, date: u.startingWeightDate };
    await this.repo.setCurrent(
      userId,
      fallback.weightKg,
      fallback.date,
      date,
      this.clock().toISOString(),
    );
  }
}
