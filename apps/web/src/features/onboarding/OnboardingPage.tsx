import {
  DIET_LABELS,
  DIETARY_PREFERENCES,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  FITNESS_GOAL_LABELS,
  FITNESS_GOALS,
  GENDER_LABELS,
  GENDERS,
} from '@fitcircle/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ChoiceGroup } from '@/components/form/ChoiceGroup';
import { Field } from '@/components/form/Field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { useSession } from '@/features/auth/useAuth';
import { useSaveProfile } from '@/features/profile/api';
import { ApiError } from '@/services/apiClient';
import { cn } from '@/utils/cn';
import {
  allTimezones,
  detectTimezone,
  onboardingFormSchema,
  STEP_FIELDS,
  toOnboardingInput,
  weightRange,
  type OnboardingFormOutput,
  type OnboardingFormValues,
} from './onboardingForm';

const STEPS = ['About you', 'Body', 'Training', 'Preferences'];

const GOAL_DESCRIPTIONS = {
  fat_loss: 'Lose fat while keeping strength',
  muscle_gain: 'Build size and muscle',
  weight_maintenance: 'Stay where you are',
  strength_improvement: 'Lift heavier',
  general_fitness: 'Feel fitter and healthier',
} as const;

export function OnboardingPage() {
  const navigate = useNavigate();
  const { data: user } = useSession();
  const save = useSaveProfile();
  const [step, setStep] = useState(0);
  const timezones = useMemo(() => allTimezones(), []);

  const form = useForm<OnboardingFormValues, unknown, OnboardingFormOutput>({
    resolver: zodResolver(onboardingFormSchema),
    mode: 'onTouched',
    defaultValues: {
      name: user?.name ?? '',
      unitSystem: 'metric',
      workoutFrequency: 4,
      timezone: detectTimezone(),
    },
  });
  const { register, control, trigger, handleSubmit, formState } = form;
  const { errors } = formState;
  const unitSystem = useWatch({ control, name: 'unitSystem' });
  const diet = useWatch({ control, name: 'dietaryPreference' });
  const wr = weightRange(unitSystem);

  const next = async () => {
    if (await trigger(STEP_FIELDS[step])) setStep((s) => s + 1);
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(toOnboardingInput(values));
      toast.success("You're all set! Welcome to FitCircle AI.");
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        navigate('/', { replace: true });
        return;
      }
      toast.error(
        err instanceof ApiError ? err.message : 'Could not save your profile. Please try again.',
      );
    }
  });

  const numberField = { valueAsNumber: true } as const;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="mb-6">
        <p className="text-sm font-medium text-primary">
          Step {step + 1} of {STEPS.length}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{STEPS[step]}</h1>
        <div className="mt-4 grid grid-cols-4 gap-1.5" aria-hidden>
          {STEPS.map((s, i) => (
            <div
              key={s}
              className={cn('h-1.5 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')}
            />
          ))}
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-1 flex-col" noValidate>
        <div className="grid flex-1 content-start gap-5">
          {step === 0 && (
            <>
              <Field label="Full name" error={errors.name?.message}>
                <Input autoComplete="name" {...register('name')} />
              </Field>
              <Field label="Age" error={errors.age?.message}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={13}
                  max={100}
                  {...register('age', numberField)}
                />
              </Field>
              <Field label="Gender" optional error={errors.gender?.message}>
                <NativeSelect
                  {...register('gender', { setValueAs: (v) => (v === '' ? undefined : v) })}
                  defaultValue=""
                >
                  <option value="">Prefer not to choose</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {GENDER_LABELS[g]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Controller
                control={control}
                name="unitSystem"
                render={({ field }) => (
                  <ChoiceGroup
                    label="Units"
                    columns={2}
                    value={field.value}
                    onChange={field.onChange}
                    choices={[
                      { value: 'metric', label: 'Metric', description: 'kg, cm' },
                      { value: 'imperial', label: 'Imperial', description: 'lb, ft/in' },
                    ]}
                  />
                )}
              />
            </>
          )}

          {step === 1 && (
            <>
              {unitSystem === 'metric' ? (
                <Field label="Height (cm)" error={errors.heightCm?.message}>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    {...register('heightCm', numberField)}
                  />
                </Field>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Height (ft)" error={errors.heightFt?.message}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      {...register('heightFt', numberField)}
                    />
                  </Field>
                  <Field label="(in)" error={errors.heightIn?.message}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={11}
                      {...register('heightIn', numberField)}
                    />
                  </Field>
                </div>
              )}
              <Field label={`Current weight (${wr.unit})`} error={errors.weight?.message}>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  {...register('weight', numberField)}
                />
              </Field>
              <Field
                label={`Target weight (${wr.unit})`}
                optional
                error={errors.targetWeight?.message}
                hint="Leave empty if you don't have a weight target."
              >
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  {...register('targetWeight', numberField)}
                />
              </Field>
            </>
          )}

          {step === 2 && (
            <>
              <Controller
                control={control}
                name="goalType"
                render={({ field }) => (
                  <ChoiceGroup
                    label="Main goal"
                    value={field.value}
                    onChange={field.onChange}
                    error={errors.goalType?.message}
                    choices={FITNESS_GOALS.map((g) => ({
                      value: g,
                      label: FITNESS_GOAL_LABELS[g],
                      description: GOAL_DESCRIPTIONS[g],
                    }))}
                  />
                )}
              />
              <Controller
                control={control}
                name="experienceLevel"
                render={({ field }) => (
                  <ChoiceGroup
                    label="Experience"
                    columns={3}
                    value={field.value}
                    onChange={field.onChange}
                    error={errors.experienceLevel?.message}
                    choices={EXPERIENCE_LEVELS.map((e) => ({
                      value: e,
                      label: EXPERIENCE_LABELS[e],
                    }))}
                  />
                )}
              />
              <Field label="Workouts per week" error={errors.workoutFrequency?.message}>
                <NativeSelect {...register('workoutFrequency', numberField)}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'day' : 'days'}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </>
          )}

          {step === 3 && (
            <>
              <Controller
                control={control}
                name="dietaryPreference"
                render={({ field }) => (
                  <ChoiceGroup
                    label="Dietary preference"
                    columns={2}
                    value={field.value}
                    onChange={field.onChange}
                    error={errors.dietaryPreference?.message}
                    choices={DIETARY_PREFERENCES.map((d) => ({ value: d, label: DIET_LABELS[d] }))}
                  />
                )}
              />
              {diet === 'other' && (
                <Field
                  label="Describe your diet"
                  optional
                  error={errors.dietaryPreferenceOther?.message}
                >
                  <Input {...register('dietaryPreferenceOther')} placeholder="e.g. Pescatarian" />
                </Field>
              )}
              <Field
                label="Timezone"
                error={errors.timezone?.message}
                hint="Used for your schedule and daily stats."
              >
                <NativeSelect {...register('timezone')}>
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replaceAll('_', ' ')}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Alert variant="info">
                FitCircle AI offers general fitness guidance, not medical advice. Check with a
                doctor before starting a new programme if you have health concerns.
              </Alert>
            </>
          )}
        </div>

        <div className="sticky bottom-0 mt-8 flex gap-3 bg-background pt-3">
          {step > 0 && (
            <Button type="button" variant="outline" size="lg" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button type="button" size="lg" className="flex-1" onClick={next}>
              Continue <ArrowRight />
            </Button>
          ) : (
            <Button type="submit" size="lg" className="flex-1" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Finish'} <Check />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
