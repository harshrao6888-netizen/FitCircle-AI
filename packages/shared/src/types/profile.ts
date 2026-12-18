import type {
  DietaryPreference,
  ExperienceLevel,
  FitnessGoal,
  Gender,
  UnitSystem,
} from '../constants/enums';

export interface AiConsent {
  granted: boolean;
  version: string;
  updatedAt: string;
}

/** Profile as returned by GET/PATCH /profile (canonical units). */
export interface Profile {
  userId: string;
  name: string;
  /** Approximate: derived from the stored birth year. */
  age: number;
  birthYear: number;
  gender?: Gender;
  heightCm: number;
  startingWeightKg: number;
  startingWeightDate: string;
  currentWeightKg: number;
  currentWeightDate: string;
  currentGoalId: string;
  currentGoalType: FitnessGoal;
  targetWeightKg?: number;
  experienceLevel: ExperienceLevel;
  workoutFrequency: number;
  dietaryPreference: DietaryPreference;
  dietaryPreferenceOther?: string;
  unitSystem: UnitSystem;
  timezone: string;
  onboardingCompletedAt: string;
  aiConsent?: AiConsent;
  createdAt: string;
  updatedAt: string;
}

export interface FitnessGoalRecord {
  goalId: string;
  goalType: FitnessGoal;
  targetWeightKg?: number;
  status: 'active' | 'superseded';
  startedAt: string;
  endedAt?: string;
  createdAt: string;
  updatedAt: string;
}
