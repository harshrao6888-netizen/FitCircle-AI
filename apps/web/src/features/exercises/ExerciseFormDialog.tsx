import {
  EQUIPMENT,
  EQUIPMENT_LABELS,
  exerciseCreateSchema,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  TRACKING_TYPE_LABELS,
  TRACKING_TYPES,
  type Exercise,
  type ExerciseCreateInput,
  type MuscleGroup,
} from '@fitcircle/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Field } from '@/components/form/Field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { ApiError } from '@/services/apiClient';
import { cn } from '@/utils/cn';
import { useCreateExercise, useUpdateExercise } from './api';

type Values = z.input<typeof exerciseCreateSchema>;
type Output = z.output<typeof exerciseCreateSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this exercise; omit to create a new one. */
  exercise?: Exercise;
  onSaved?: (exercise: Exercise) => void;
}

export function ExerciseFormDialog({ open, onOpenChange, exercise, onSaved }: Props) {
  const create = useCreateExercise();
  const update = useUpdateExercise(exercise?.exerciseId ?? '');
  const { register, control, handleSubmit, reset, formState } = useForm<Values, unknown, Output>({
    resolver: zodResolver(exerciseCreateSchema),
    values: exercise
      ? {
          name: exercise.name,
          primaryMuscle: exercise.primaryMuscle,
          secondaryMuscles: exercise.secondaryMuscles,
          equipment: exercise.equipment,
          instructions: exercise.instructions,
          trackingType: exercise.trackingType,
        }
      : {
          name: '',
          primaryMuscle: 'chest',
          secondaryMuscles: [],
          equipment: 'barbell',
          instructions: '',
          trackingType: 'weight_reps',
        },
  });
  const primary = useWatch({ control, name: 'primaryMuscle' });
  const { errors } = formState;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = exercise
        ? await update.mutateAsync(values)
        : await create.mutateAsync(values as ExerciseCreateInput);
      toast.success(exercise ? 'Exercise updated.' : 'Exercise created.');
      onSaved?.(saved);
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save the exercise.');
    }
  });

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{exercise ? 'Edit exercise' : 'New custom exercise'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <Field label="Name" error={errors.name?.message}>
            <Input {...register('name')} placeholder="e.g. Landmine Press" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Main muscle">
              <NativeSelect {...register('primaryMuscle')}>
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {MUSCLE_GROUP_LABELS[m]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Equipment">
              <NativeSelect {...register('equipment')}>
                {EQUIPMENT.map((e) => (
                  <option key={e} value={e}>
                    {EQUIPMENT_LABELS[e]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Controller
            control={control}
            name="secondaryMuscles"
            render={({ field }) => {
              const selected = new Set<MuscleGroup>(field.value ?? []);
              return (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">
                    Also works <span className="font-normal text-muted-foreground">(optional)</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {MUSCLE_GROUPS.filter((m) => m !== primary).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={selected.has(m)}
                        onClick={() => {
                          if (selected.has(m)) selected.delete(m);
                          else selected.add(m);
                          field.onChange([...selected]);
                        }}
                        className={cn(
                          'h-8 rounded-full border px-3 text-xs font-medium',
                          selected.has(m)
                            ? 'border-primary bg-accent text-accent-foreground'
                            : 'hover:bg-muted',
                        )}
                      >
                        {MUSCLE_GROUP_LABELS[m]}
                      </button>
                    ))}
                  </div>
                  {errors.secondaryMuscles && (
                    <p className="mt-1 text-sm text-destructive">
                      {errors.secondaryMuscles.message}
                    </p>
                  )}
                </fieldset>
              );
            }}
          />
          <Field
            label="How it's tracked"
            hint={exercise ? "Can't change once used in a routine or workout." : undefined}
          >
            <NativeSelect {...register('trackingType')}>
              {TRACKING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TRACKING_TYPE_LABELS[t]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Instructions" optional error={errors.instructions?.message}>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
              {...register('instructions')}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
