import type { FitnessGoalRecord, GoalCreateInput, GoalUpdateInput } from '@fitcircle/shared';
import { ulid } from 'ulid';
import { AppError } from '../../utils/errors';
import type { ProfileRepository } from '../profile/profile.repository';
import type { GoalItem } from '../profile/profile.types';
import type { GoalsRepository } from './goals.repository';

const toRecord = ({ userId: _userId, ...goal }: GoalItem): FitnessGoalRecord => goal;

export class GoalsService {
  constructor(
    private readonly goals: GoalsRepository,
    private readonly profiles: ProfileRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(userId: string): Promise<FitnessGoalRecord[]> {
    return (await this.goals.list(userId)).map(toRecord);
  }

  /** Changing objectives keeps history: the active goal is superseded, not edited. */
  async create(userId: string, input: GoalCreateInput): Promise<FitnessGoalRecord> {
    const user = await this.profiles.get(userId);
    if (!user) throw new AppError('INVALID_STATE', 409, 'Complete onboarding first');
    const now = this.clock();
    const iso = now.toISOString();
    const goal: GoalItem = {
      userId,
      goalId: ulid(now.getTime()),
      goalType: input.goalType,
      targetWeightKg: input.targetWeightKg,
      status: 'active',
      startedAt: iso,
      createdAt: iso,
      updatedAt: iso,
    };
    await this.goals.replaceActiveGoal(userId, user.currentGoalId, goal);
    return toRecord(goal);
  }

  async update(userId: string, goalId: string, input: GoalUpdateInput): Promise<FitnessGoalRecord> {
    const goal = await this.goals.get(userId, goalId);
    if (!goal) throw AppError.notFound('Goal');
    if (goal.status !== 'active') {
      throw new AppError('INVALID_STATE', 409, 'Only the current goal can be edited');
    }
    const now = this.clock().toISOString();
    await this.goals.updateActiveTarget(userId, goalId, input.targetWeightKg, now);
    const { targetWeightKg: _old, ...rest } = goal;
    return toRecord({
      ...rest,
      ...(input.targetWeightKg === null ? {} : { targetWeightKg: input.targetWeightKg }),
      updatedAt: now,
    });
  }
}
