import type { Exercise } from '@fitcircle/shared';

/** Exercises table item. ownerId is SYSTEM or the owning user's ID. */
export interface ExerciseItem extends Omit<Exercise, 'isCustom'> {
  ownerId: string;
  nameLower: string;
}
