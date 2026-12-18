import type { RecordType } from '../calc/records';
import type {
  DietaryPreference,
  Equipment,
  Weekday,
  ExperienceLevel,
  FitnessGoal,
  Gender,
  MuscleGroup,
  TrackingType,
} from './enums';

export const FITNESS_GOAL_LABELS: Record<FitnessGoal, string> = {
  fat_loss: 'Fat loss',
  muscle_gain: 'Muscle gain',
  weight_maintenance: 'Weight maintenance',
  strength_improvement: 'Strength improvement',
  general_fitness: 'General fitness',
};

export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const DIET_LABELS: Record<DietaryPreference, string> = {
  vegetarian: 'Vegetarian',
  non_vegetarian: 'Non-vegetarian',
  vegan: 'Vegan',
  other: 'Other',
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Male',
  female: 'Female',
  non_binary: 'Non-binary',
  prefer_not_to_say: 'Prefer not to say',
};

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  legs: 'Legs',
  core: 'Core',
  cardio: 'Cardio',
  full_body: 'Full body',
};

export const TRACKING_TYPE_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight & reps',
  bodyweight_reps: 'Bodyweight & reps',
  duration: 'Duration',
};

/** Bump when the data shared with the AI provider changes; users are asked to consent again. */
export const AI_CONSENT_VERSION = '1';

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  band: 'Band',
  other: 'Other',
};

export const WEEKDAY_LABELS: Record<Weekday, { short: string; long: string }> = {
  1: { short: 'Mon', long: 'Monday' },
  2: { short: 'Tue', long: 'Tuesday' },
  3: { short: 'Wed', long: 'Wednesday' },
  4: { short: 'Thu', long: 'Thursday' },
  5: { short: 'Fri', long: 'Friday' },
  6: { short: 'Sat', long: 'Saturday' },
  7: { short: 'Sun', long: 'Sunday' },
};

export const RECORD_TYPE_LABELS: Record<RecordType, string> = {
  heaviestSet: 'Heaviest set',
  bestSessionVolume: 'Best session volume',
  maxRepsInSet: 'Most reps in a set',
  maxSessionReps: 'Most reps in a session',
  longestSet: 'Longest set',
  longestSessionDuration: 'Longest total time',
};
