import type { Exercise, PreviousPerformance, UnitSystem, WorkoutSession } from '@fitcircle/shared';
import { Dumbbell, Plus } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ExercisePickerDialog } from '@/features/routines/ExercisePickerDialog';
import { addExercises, MAX_EXERCISES } from '../session';
import { ExerciseLogCard } from './ExerciseLogCard';

interface Props {
  session: WorkoutSession;
  units: UnitSystem;
  previous: Record<string, PreviousPerformance>;
  update: (fn: (s: WorkoutSession) => WorkoutSession) => void;
  onSetDone?: (restSec: number) => void;
  onExercisesAdded?: (list: Exercise[]) => void;
}

/** Exercise cards, "add exercise" and workout notes; shared by the live and edit views. */
export function WorkoutLog({
  session,
  units,
  previous,
  update,
  onSetDone,
  onExercisesAdded,
}: Props) {
  const [picking, setPicking] = useState(false);
  const full = session.exercises.length >= MAX_EXERCISES;
  return (
    <div className="grid gap-4">
      {session.exercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No exercises yet"
          description="Add the exercises you're doing today."
          action={
            <Button onClick={() => setPicking(true)}>
              <Plus /> Add exercises
            </Button>
          }
        />
      ) : (
        <>
          <ol className="grid gap-3">
            {session.exercises.map((e, i) => (
              <ExerciseLogCard
                key={e.entryId}
                exercise={e}
                index={i}
                count={session.exercises.length}
                units={units}
                previous={previous[e.exerciseId]}
                update={update}
                onSetDone={onSetDone}
              />
            ))}
          </ol>
          <Button variant="outline" disabled={full} onClick={() => setPicking(true)}>
            <Plus /> {full ? `Up to ${MAX_EXERCISES} exercises` : 'Add exercise'}
          </Button>
        </>
      )}

      <div className="grid gap-2">
        <Label htmlFor="workout-notes">Workout notes</Label>
        <textarea
          id="workout-notes"
          rows={3}
          maxLength={1000}
          placeholder="How did it feel? Anything to remember next time?"
          className="w-full rounded-md border bg-background px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
          value={session.notes ?? ''}
          onChange={(e) => {
            const notes = e.target.value;
            update((s) => ({ ...s, notes }));
          }}
        />
      </div>

      <ExercisePickerDialog
        open={picking}
        onOpenChange={setPicking}
        onAdd={(list) => {
          update((s) => addExercises(s, list, previous));
          onExercisesAdded?.(list);
        }}
      />
    </div>
  );
}
