import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  type ApiErrorDetail,
  type Routine,
  type UnitSystem,
} from '@fitcircle/shared';
import { ArrowLeft, ListPlus, Plus, SearchX } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/form/Field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { ApiError } from '@/services/apiClient';
import { cn } from '@/utils/cn';
import { useCreateRoutine, useRoutine, useRoutines, useUpdateRoutine } from './api';
import {
  dayOwners,
  EMPTY_STATE,
  entryFromExercise,
  moveItem,
  stateFromRoutine,
  toggleDay,
  toRoutineInput,
  validateState,
  type EditorEntry,
  type EditorState,
} from './editor';
import { ExercisePickerDialog } from './ExercisePickerDialog';
import { RoutineEntryCard } from './RoutineEntryCard';

/** Map API error paths like "exercises.2.sets.1.reps" to editor entry keys. */
function serverEntryErrors(details: ApiErrorDetail[] | undefined, entries: EditorEntry[]) {
  const out: Record<string, string> = {};
  for (const d of details ?? []) {
    const m = /^exercises\.(\d+)/.exec(d.path);
    const entry = m ? entries[Number(m[1])] : undefined;
    if (entry) out[entry.key] = d.message;
  }
  return out;
}

export function RoutineEditorPage() {
  const { id } = useParams();
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const existing = useRoutine(id);

  if (!id) return <RoutineEditor units={units} />;
  if (existing.isPending) return <Skeleton className="h-96" />;
  if (existing.isError || existing.data.status === 'archived')
    return (
      <EmptyState
        icon={SearchX}
        title={
          existing.data?.status === 'archived' ? 'This routine is archived' : 'Routine not found'
        }
        action={
          <Button asChild>
            <Link to="/workout">Back to workouts</Link>
          </Button>
        }
      />
    );
  return <RoutineEditor key={existing.data.routineId} units={units} routine={existing.data} />;
}

function RoutineEditor({ units, routine }: { units: UnitSystem; routine?: Routine }) {
  const isNew = !routine;
  const navigate = useNavigate();
  const all = useRoutines('active');
  const create = useCreateRoutine();
  const update = useUpdateRoutine(routine?.routineId ?? '');

  const initial = useMemo(
    () => (routine ? stateFromRoutine(routine, units) : EMPTY_STATE),
    [routine, units],
  );
  const [state, setState] = useState<EditorState>(initial);
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; entries: Record<string, string> }>({
    entries: {},
  });
  const saved = useRef(false);

  const dirty = JSON.stringify(state) !== JSON.stringify(initial);
  const blocker = useBlocker(() => dirty && !saved.current);
  const owners = useMemo(
    () => dayOwners(all.data ?? [], routine?.routineId),
    [all.data, routine?.routineId],
  );
  const pending = create.isPending || update.isPending;

  const replaceEntry = (key: string, next: EditorEntry) =>
    setState((s) => ({
      ...s,
      exercises: s.exercises.map((e) => (e.key === key ? next : e)),
    }));

  const save = async () => {
    const v = validateState(state);
    setErrors(v);
    if (v.name || Object.keys(v.entries).length) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    const body = toRoutineInput(state, units);
    try {
      if (routine) {
        await update.mutateAsync({
          ...body,
          description: body.description ?? null,
          expectedVersion: routine.version,
        });
      } else {
        await create.mutateAsync(body);
      }
      saved.current = true;
      toast.success(isNew ? 'Routine created.' : 'Routine saved.');
      navigate('/workout', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors({ entries: serverEntryErrors(err.details, state.exercises) });
        toast.error(
          err.code === 'VERSION_CONFLICT'
            ? 'This routine was changed on another device. Reload the page to get the latest version.'
            : err.message,
        );
      } else toast.error('Could not save the routine.');
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 mb-3" onClick={() => navigate('/workout')}>
        <ArrowLeft /> Workouts
      </Button>
      <h1 className="mb-6 text-2xl font-bold tracking-tight">
        {isNew ? 'New routine' : 'Edit routine'}
      </h1>

      <div className="grid gap-5">
        <Card>
          <Field label="Routine name" error={errors.name}>
            <Input
              value={state.name}
              maxLength={100}
              placeholder="e.g. Push day"
              onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
            />
          </Field>
          <Field label="Notes" optional>
            <Input
              value={state.description}
              maxLength={500}
              placeholder="Focus, warm-up, anything to remember"
              onChange={(e) => setState((s) => ({ ...s, description: e.target.value }))}
            />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Schedule</legend>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d) => {
                const on = state.scheduledDays.includes(d);
                const owner = owners.get(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${WEEKDAY_LABELS[d].long}${owner && !on ? ` (currently ${owner})` : ''}`}
                    onClick={() =>
                      setState((s) => ({ ...s, scheduledDays: toggleDay(s.scheduledDays, d) }))
                    }
                    className={cn(
                      'flex h-12 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors',
                      on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
                    )}
                  >
                    {WEEKDAY_LABELS[d].short}
                    {owner && !on && (
                      <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {state.scheduledDays.some((d) => owners.has(d))
                ? `Saving moves ${state.scheduledDays
                    .filter((d) => owners.has(d))
                    .map((d) => `${WEEKDAY_LABELS[d].short} from “${owners.get(d)}”`)
                    .join(', ')} to this routine.`
                : 'Days without a routine are rest days. A dot means another routine uses that day.'}
            </p>
          </fieldset>
        </Card>

        <section aria-labelledby="exercises-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="exercises-heading" className="font-semibold">
              Exercises <span className="text-muted-foreground">({state.exercises.length})</span>
            </h2>
            {state.exercises.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
                <Plus /> Add
              </Button>
            )}
          </div>
          {state.exercises.length === 0 ? (
            <EmptyState
              icon={ListPlus}
              title="No exercises yet"
              description="Add the exercises you want to do in this routine."
              action={
                <Button onClick={() => setPicking(true)}>
                  <Plus /> Add exercises
                </Button>
              }
            />
          ) : (
            <ol className="grid gap-3">
              {state.exercises.map((e, i) => (
                <RoutineEntryCard
                  key={e.key}
                  entry={e}
                  index={i}
                  count={state.exercises.length}
                  units={units}
                  error={errors.entries[e.key]}
                  onChange={(next) => replaceEntry(e.key, next)}
                  onMove={(to) =>
                    setState((s) => ({ ...s, exercises: moveItem(s.exercises, i, to) }))
                  }
                  onRemove={() =>
                    setState((s) => ({
                      ...s,
                      exercises: s.exercises.filter((x) => x.key !== e.key),
                    }))
                  }
                />
              ))}
            </ol>
          )}
        </section>

        <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-xl border bg-background/95 p-3 backdrop-blur lg:bottom-4">
          <Button variant="outline" onClick={() => navigate('/workout')} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || (!dirty && !isNew)}>
            {pending ? 'Saving…' : isNew ? 'Create routine' : 'Save changes'}
          </Button>
        </div>
      </div>

      <ExercisePickerDialog
        open={picking}
        onOpenChange={setPicking}
        onAdd={(list) =>
          setState((s) => ({
            ...s,
            exercises: [...s.exercises, ...list.map(entryFromExercise)].slice(0, 30),
          }))
        }
      />
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Discard changes?"
        description="You have unsaved changes to this routine."
        confirmLabel="Discard"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}
