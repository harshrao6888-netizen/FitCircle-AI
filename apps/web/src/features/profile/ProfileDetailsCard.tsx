import {
  DIET_LABELS,
  DIETARY_PREFERENCES,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  GENDER_LABELS,
  GENDERS,
  type Profile,
  type UnitSystem,
} from '@fitcircle/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { ChoiceGroup } from '@/components/form/ChoiceGroup';
import { Field } from '@/components/form/Field';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { allTimezones, heightToCm } from '@/features/onboarding/onboardingForm';
import { ApiError } from '@/services/apiClient';
import { useSaveProfile } from './api';
import {
  formToUpdate,
  heightFields,
  profileFormSchema,
  profileToForm,
  type ProfileFormOutput,
  type ProfileFormValues,
} from './profileForm';

export function ProfileDetailsCard({ profile }: { profile: Profile }) {
  const save = useSaveProfile();
  const timezones = useMemo(() => allTimezones(), []);
  const form = useForm<ProfileFormValues, unknown, ProfileFormOutput>({
    resolver: zodResolver(profileFormSchema),
    values: profileToForm(profile),
  });
  const { register, control, getValues, setValue, handleSubmit, formState } = form;
  const { errors, isDirty } = formState;
  const unitSystem = useWatch({ control, name: 'unitSystem' });
  const diet = useWatch({ control, name: 'dietaryPreference' });
  const num = { valueAsNumber: true } as const;

  /** Keep the entered height when switching units. */
  const switchUnits = (next: UnitSystem) => {
    const v = getValues();
    const cm = heightToCm({
      unitSystem: v.unitSystem,
      heightCm: v.heightCm as number | undefined,
      heightFt: v.heightFt as number | undefined,
      heightIn: v.heightIn as number | undefined,
    });
    setValue('unitSystem', next, { shouldDirty: true });
    if (cm !== undefined && Number.isFinite(cm)) {
      for (const [k, val] of Object.entries(heightFields(cm, next))) {
        setValue(k as 'heightCm' | 'heightFt' | 'heightIn', val, { shouldDirty: true });
      }
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(formToUpdate(values));
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save your profile.');
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Personal details</CardTitle>
        <CardDescription>Used to personalise your plan and AI coaching.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} className="grid gap-5" noValidate>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" error={errors.name?.message}>
            <Input autoComplete="name" {...register('name')} />
          </Field>
          <Field label="Age" error={errors.age?.message}>
            <Input type="number" inputMode="numeric" {...register('age', num)} />
          </Field>
          <Field label="Gender" optional>
            <NativeSelect
              {...register('gender', { setValueAs: (v) => (v === '' ? undefined : v) })}
            >
              <option value="">Prefer not to choose</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {GENDER_LABELS[g]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {unitSystem === 'metric' ? (
            <Field label="Height (cm)" error={errors.heightCm?.message}>
              <Input type="number" inputMode="decimal" step="0.1" {...register('heightCm', num)} />
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Height (ft)" error={errors.heightFt?.message}>
                <Input type="number" inputMode="numeric" {...register('heightFt', num)} />
              </Field>
              <Field label="(in)">
                <Input type="number" inputMode="numeric" {...register('heightIn', num)} />
              </Field>
            </div>
          )}
        </div>

        <Controller
          control={control}
          name="unitSystem"
          render={({ field }) => (
            <ChoiceGroup
              label="Units"
              columns={2}
              value={field.value}
              onChange={switchUnits}
              choices={[
                { value: 'metric', label: 'Metric', description: 'kg, cm' },
                { value: 'imperial', label: 'Imperial', description: 'lb, ft/in' },
              ]}
            />
          )}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Experience">
            <NativeSelect {...register('experienceLevel')}>
              {EXPERIENCE_LEVELS.map((e) => (
                <option key={e} value={e}>
                  {EXPERIENCE_LABELS[e]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Workouts per week">
            <NativeSelect {...register('workoutFrequency', num)}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Dietary preference">
            <NativeSelect {...register('dietaryPreference')}>
              {DIETARY_PREFERENCES.map((d) => (
                <option key={d} value={d}>
                  {DIET_LABELS[d]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {diet === 'other' && (
            <Field
              label="Describe your diet"
              optional
              error={errors.dietaryPreferenceOther?.message}
            >
              <Input {...register('dietaryPreferenceOther')} />
            </Field>
          )}
          <Field label="Timezone" className="sm:col-span-2">
            <NativeSelect {...register('timezone')}>
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replaceAll('_', ' ')}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
