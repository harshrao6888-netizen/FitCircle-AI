import {
  AI_CONSENT_VERSION,
  onboardingSchema,
  profileUpdateSchema,
  type Profile,
} from '@fitcircle/shared';
import { ulid } from 'ulid';
import { AppError } from '../../utils/errors';
import { currentYearIn, localDateIn } from '../../utils/time';
import type { ProfileRepository } from './profile.repository';
import type { GoalItem, UserItem } from './profile.types';

const INTERNAL_FIELDS = ['version', 'activeSessionId', 'aiUsage'] as const;

export function toProfile(item: UserItem, now = new Date()): Profile {
  const rest: Record<string, unknown> = { ...item };
  for (const f of INTERNAL_FIELDS) delete rest[f];
  return {
    ...(rest as Omit<Profile, 'age'>),
    age: currentYearIn(item.timezone, now) - item.birthYear,
  };
}

export class ProfileService {
  constructor(
    private readonly repo: ProfileRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async getProfile(userId: string): Promise<Profile> {
    const item = await this.repo.get(userId);
    if (!item) throw AppError.notFound('Profile');
    return toProfile(item, this.clock());
  }

  /**
   * First call creates the profile (onboarding, full payload required); later calls are partial updates.
   * Validation depends on that state, so it happens here rather than in route middleware.
   */
  async patchProfile(
    userId: string,
    body: unknown,
  ): Promise<{ profile: Profile; created: boolean }> {
    const existing = await this.repo.get(userId);
    return existing
      ? { profile: await this.update(existing, body), created: false }
      : { profile: await this.onboard(userId, body), created: true };
  }

  private async onboard(userId: string, body: unknown): Promise<Profile> {
    const input = onboardingSchema.parse(body);
    const now = this.clock();
    const iso = now.toISOString();
    const today = localDateIn(input.timezone, now);
    const goalId = ulid(now.getTime());

    const goal: GoalItem = {
      userId,
      goalId,
      goalType: input.goalType,
      targetWeightKg: input.targetWeightKg,
      status: 'active',
      startedAt: iso,
      createdAt: iso,
      updatedAt: iso,
    };
    const user: UserItem = {
      userId,
      name: input.name,
      birthYear: currentYearIn(input.timezone, now) - input.age,
      gender: input.gender,
      heightCm: input.heightCm,
      startingWeightKg: input.currentWeightKg,
      startingWeightDate: today,
      currentWeightKg: input.currentWeightKg,
      currentWeightDate: today,
      currentGoalId: goalId,
      currentGoalType: input.goalType,
      targetWeightKg: input.targetWeightKg,
      experienceLevel: input.experienceLevel,
      workoutFrequency: input.workoutFrequency,
      dietaryPreference: input.dietaryPreference,
      dietaryPreferenceOther:
        input.dietaryPreference === 'other' ? input.dietaryPreferenceOther || undefined : undefined,
      unitSystem: input.unitSystem,
      timezone: input.timezone,
      onboardingCompletedAt: iso,
      createdAt: iso,
      updatedAt: iso,
      version: 1,
    };
    await this.repo.createWithGoal(userId, user, goal);
    return toProfile(user, now);
  }

  private async update(existing: UserItem, body: unknown): Promise<Profile> {
    const input = profileUpdateSchema.parse(body);
    const now = this.clock();
    const { age, aiConsent, ...rest } = input;
    const timezone = input.timezone ?? existing.timezone;
    const fields: Record<string, unknown> = { ...rest, updatedAt: now.toISOString() };

    if (age !== undefined) fields.birthYear = currentYearIn(timezone, now) - age;
    if (aiConsent) {
      fields.aiConsent = {
        granted: aiConsent.granted,
        version: AI_CONSENT_VERSION,
        updatedAt: now.toISOString(),
      };
    }
    const diet = input.dietaryPreference ?? existing.dietaryPreference;
    if (diet !== 'other') fields.dietaryPreferenceOther = null;

    const updated = await this.repo.update(existing.userId, fields);
    return toProfile(updated, now);
  }
}
