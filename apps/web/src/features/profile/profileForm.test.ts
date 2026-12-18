import type { Profile } from '@fitcircle/shared';
import { describe, expect, it } from 'vitest';
import { formToUpdate, heightFields, profileFormSchema, profileToForm } from './profileForm';

const profile = {
  name: 'Asha',
  age: 28,
  heightCm: 177.8,
  unitSystem: 'imperial',
  experienceLevel: 'beginner',
  workoutFrequency: 3,
  dietaryPreference: 'vegan',
  timezone: 'Asia/Kolkata',
} as Profile;

describe('profile form', () => {
  it('splits height into feet and inches for imperial users', () => {
    expect(heightFields(177.8, 'imperial')).toMatchObject({ heightFt: 5, heightIn: 10 });
    expect(heightFields(182.88, 'imperial')).toMatchObject({ heightFt: 6, heightIn: 0 });
    expect(heightFields(172.04, 'metric')).toMatchObject({ heightCm: 172 });
  });

  it('round-trips a profile through the form to an update payload', () => {
    const values = profileFormSchema.parse(profileToForm(profile));
    expect(formToUpdate(values)).toMatchObject({
      name: 'Asha',
      heightCm: 177.8,
      gender: null,
      dietaryPreferenceOther: null,
      unitSystem: 'imperial',
    });
  });
});
