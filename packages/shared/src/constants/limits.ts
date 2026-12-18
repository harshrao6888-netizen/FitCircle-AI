/** Size limits that keep DynamoDB items well under the 400 KB limit (see docs/DATABASE.md §6). */
export const LIMITS = {
  exercisesPerSession: 30,
  setsPerExercise: 20,
  notesMaxChars: 1000,
  nameMaxChars: 100,
  instructionsMaxChars: 2000,
  aiMessageMaxChars: 2000,
  repsAtWeightEntries: 50,
  activeRoutines: 50,
  customExercises: 200,
  descriptionMaxChars: 500,
  secondaryMuscles: 5,
} as const;

/** Plausible ranges in canonical units (kg, cm). */
export const RANGES = {
  bodyWeightKg: { min: 20, max: 400 },
  heightCm: { min: 100, max: 250 },
  measurementCm: { min: 10, max: 300 },
  liftWeightKg: { min: 0, max: 1000 },
  reps: { min: 0, max: 1000 },
  durationSec: { min: 0, max: 86_400 },
  restSec: { min: 0, max: 900 },
  plannedSets: { min: 1, max: 20 },
  plannedReps: { min: 1, max: 100 },
} as const;
