export const FITNESS_GOALS = [
  'fat_loss',
  'muscle_gain',
  'weight_maintenance',
  'strength_improvement',
  'general_fitness',
] as const;
export type FitnessGoal = (typeof FITNESS_GOALS)[number];

export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const DIETARY_PREFERENCES = ['vegetarian', 'non_vegetarian', 'vegan', 'other'] as const;
export type DietaryPreference = (typeof DIETARY_PREFERENCES)[number];

export const GENDERS = ['male', 'female', 'non_binary', 'prefer_not_to_say'] as const;
export type Gender = (typeof GENDERS)[number];

export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'legs',
  'core',
  'cardio',
  'full_body',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const TRACKING_TYPES = ['weight_reps', 'bodyweight_reps', 'duration'] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const WORKOUT_STATUSES = ['in_progress', 'completed', 'discarded'] as const;
export type WorkoutStatus = (typeof WORKOUT_STATUSES)[number];

/** Owner ID used for predefined (seeded) exercises. */
export const SYSTEM_OWNER_ID = 'SYSTEM';

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** ISO weekday numbers: 1 = Monday … 7 = Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const ROUTINE_STATUSES = ['active', 'archived'] as const;
export type RoutineStatus = (typeof ROUTINE_STATUSES)[number];
