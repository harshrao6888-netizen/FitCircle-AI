import {
  displayLength,
  displayWeight,
  lengthUnit,
  parseLength,
  parseWeight,
  progressCreateSchema,
  weightUnit,
  type ProgressEntry,
  type UnitSystem,
} from '@fitcircle/shared';
import { useState } from 'react';
import { toast } from 'sonner';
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
import { ApiError } from '@/services/apiClient';
import { useLogProgress, useUpdateProgress } from './api';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  units: UnitSystem;
  today: string;
  /** Edit this entry; otherwise log a new one. */
  entry?: ProgressEntry;
}

type FormValues = Record<'date' | 'weight' | 'chest' | 'waist' | 'arm' | 'notes', string>;
const MEASUREMENTS = [
  ['chest', 'chestCm', 'Chest'],
  ['waist', 'waistCm', 'Waist'],
  ['arm', 'armCm', 'Arm'],
] as const;

function initialValues(
  entry: ProgressEntry | undefined,
  units: UnitSystem,
  today: string,
): FormValues {
  const len = (cm?: number) => (cm === undefined ? '' : String(displayLength(cm, units)));
  return {
    date: entry?.date ?? today,
    weight: entry ? String(displayWeight(entry.weightKg, units)) : '',
    chest: len(entry?.chestCm),
    waist: len(entry?.waistCm),
    arm: len(entry?.armCm),
    notes: entry?.notes ?? '',
  };
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));

export function ProgressEntryDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <EntryForm key={props.entry?.date ?? 'new'} {...props} />}
    </Dialog>
  );
}

function EntryForm({ onOpenChange, units, today, entry }: Props) {
  const [values, setValues] = useState(() => initialValues(entry, units, today));
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const log = useLogProgress();
  const update = useUpdateProgress();
  const pending = log.isPending || update.isPending;
  const set =
    (k: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = num(values.weight);
    const body = {
      date: values.date,
      weightKg: w === undefined || Number.isNaN(w) ? Number.NaN : parseWeight(w, units),
      ...Object.fromEntries(
        MEASUREMENTS.map(([k, key]) => {
          const n = num(values[k]);
          return [key, n === undefined || Number.isNaN(n) ? undefined : parseLength(n, units)];
        }),
      ),
      notes: values.notes.trim() || undefined,
    };
    const parsed = progressCreateSchema.safeParse(body);
    const next: typeof errors = {};
    if (values.date > today) next.date = "The date can't be in the future";
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        const k =
          field === 'weightKg'
            ? 'weight'
            : field === 'date'
              ? 'date'
              : MEASUREMENTS.find(([, key]) => key === field)?.[0];
        if (k && !next[k])
          next[k] =
            k === 'weight'
              ? 'Enter a realistic weight'
              : k === 'date'
                ? 'Pick a date'
                : 'Enter a realistic measurement';
      }
    }
    setErrors(next);
    if (Object.keys(next).length || !parsed.success) return;

    try {
      if (entry) {
        const { date: _d, ...rest } = parsed.data;
        await update.mutateAsync({
          date: entry.date,
          body: {
            weightKg: rest.weightKg,
            chestCm: rest.chestCm ?? null,
            waistCm: rest.waistCm ?? null,
            armCm: rest.armCm ?? null,
            notes: rest.notes ?? null,
          },
        });
        toast.success('Entry updated.');
      } else {
        await log.mutateAsync(parsed.data);
        toast.success('Weight logged.');
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') setErrors({ date: err.message });
      else toast.error(err instanceof Error ? err.message : 'Could not save the entry.');
    }
  };

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{entry ? 'Edit entry' : 'Log weight'}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" error={errors.date}>
            <Input
              type="date"
              max={today}
              value={values.date}
              disabled={!!entry}
              onChange={set('date')}
            />
          </Field>
          <Field label={`Weight (${weightUnit(units)})`} error={errors.weight}>
            <Input
              inputMode="decimal"
              autoComplete="off"
              value={values.weight}
              onChange={set('weight')}
              autoFocus
            />
          </Field>
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">
            Measurements{' '}
            <span className="font-normal text-muted-foreground">
              (optional, {lengthUnit(units)})
            </span>
          </legend>
          <div className="grid grid-cols-3 gap-3">
            {MEASUREMENTS.map(([k, , label]) => (
              <Field key={k} label={label} error={errors[k]}>
                <Input inputMode="decimal" autoComplete="off" value={values[k]} onChange={set(k)} />
              </Field>
            ))}
          </div>
        </fieldset>
        <Field label="Notes" optional>
          <Input value={values.notes} maxLength={1000} onChange={set('notes')} />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
