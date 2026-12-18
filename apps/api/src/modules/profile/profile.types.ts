import type { AiConsent, Profile } from '@fitcircle/shared';

/** Users table item (docs/DATABASE.md §3.1). Fields from later phases are optional here. */
export interface UserItem extends Omit<Profile, 'age' | 'aiConsent'> {
  aiConsent?: AiConsent;
  activeSessionId?: string;
  aiUsage?: { day: string; messages: number; inputTokens: number; outputTokens: number };
  version: number;
}

export interface GoalItem {
  userId: string;
  goalId: string;
  goalType: Profile['currentGoalType'];
  targetWeightKg?: number;
  status: 'active' | 'superseded';
  startedAt: string;
  endedAt?: string;
  createdAt: string;
  updatedAt: string;
}
