import { addDays } from '@fitcircle/shared';
import { AppError } from '../../../utils/errors';
import { localDateIn, zonedDayStartUtc } from '../../../utils/time';
import type { TokenUsage } from '../provider/AIProvider';
import type { UsageRepository } from './UsageRepository';

/** Daily message quota, reset at the user's local midnight (docs/AI_INTEGRATION.md §8). */
export class UsageService {
  constructor(
    private readonly repo: UsageRepository,
    readonly dailyLimit: number,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  today(timezone: string): string {
    return localDateIn(timezone, this.clock());
  }

  async remaining(userId: string): Promise<number> {
    const state = await this.repo.get(userId);
    if (!state) return this.dailyLimit;
    const used = state.aiUsage?.day === this.today(state.timezone) ? state.aiUsage.messages : 0;
    return Math.max(0, this.dailyLimit - used);
  }

  /** Count one message or throw 429 AI_QUOTA_EXCEEDED with Retry-After (seconds to midnight). */
  async consume(userId: string, timezone: string): Promise<{ today: string; remaining: number }> {
    const today = this.today(timezone);
    const used = await this.repo.consume(userId, today, this.dailyLimit);
    if (used === null) {
      const midnight = Date.parse(zonedDayStartUtc(addDays(today, 1), timezone));
      const retryAfter = Math.max(1, Math.ceil((midnight - this.clock().getTime()) / 1000));
      throw new AppError(
        'AI_QUOTA_EXCEEDED',
        429,
        `You've used all ${this.dailyLimit} coach messages for today. The limit resets at midnight.`,
        undefined,
        { 'Retry-After': String(retryAfter) },
      );
    }
    return { today, remaining: Math.max(0, this.dailyLimit - used) };
  }

  refund(userId: string, today: string): Promise<void> {
    return this.repo.refund(userId, today);
  }

  addTokens(userId: string, today: string, usage: TokenUsage): Promise<void> {
    return this.repo.addTokens(userId, today, usage);
  }
}
