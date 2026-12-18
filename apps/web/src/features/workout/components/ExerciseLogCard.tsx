import {
  MUSCLE_GROUP_LABELS,
  type PreviousPerformance,
  type UnitSystem,
  type WorkoutExercise,
  type WorkoutSession,
} from '@fitcircle/shared';
import {
  ArrowDown,
  ArrowUp,
  Minus,
  MoreVertical,
  Plus,
  SkipForward,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import {
  addSet,
  formatSet,
  MAX_SETS,
  moveExercise,
  removeExercise,
  removeLastSet,
  setExercise,
  setGridCols,
  toggleSetDone,
  updateSet,
} from '../session';
import { SetRow } from './SetRow';

interface Props {
  exercise: WorkoutExercise;
  index: number;
  count: number;
  units: UnitSystem;
  previous?: PreviousPerformance;
  update: (fn: (s: WorkoutSession) => WorkoutSession) => void;
  /** Called when a set is newly marked done (starts the rest timer). */
  onSetDone?: (restSec: number) => void;
}

const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function ExerciseLogCard({
  exercise: e,
  index,
  count,
  units,
  previous,
  update,
  onSetDone,
}: Props) {
  const [menu, setMenu] = useState(false);
  const type = e.snapshot.trackingType;
  const id = e.entryId;
  const doneCount = e.sets.filter((s) => s.completed).length;
  const unit = units === 'metric' ? 'kg' : 'lb';

  return (
    <li className={cn('rounded-xl border bg-card p-3 sm:p-4', e.skipped && 'opacity-70')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{e.snapshot.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {MUSCLE_GROUP_LABELS[e.snapshot.primaryMuscle]}
            {!e.skipped && ` · ${doneCount}/${e.sets.length} sets`}
          </p>
        </div>
        {e.skipped && <Badge variant="outline">Skipped</Badge>}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Options for ${e.snapshot.name}`}
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
        >
          <MoreVertical />
        </Button>
      </div>

      {menu && (
        <div className="mt-2 flex flex-wrap gap-2 border-y py-2">
          <Button
            variant="outline"
            size="sm"
            disabled={index === 0}
            onClick={() => update((s) => moveExercise(s, id, -1))}
          >
            <ArrowUp /> Up
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={index === count - 1}
            onClick={() => update((s) => moveExercise(s, id, 1))}
          >
            <ArrowDown /> Down
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              update((s) => setExercise(s, id, { skipped: !e.skipped }));
              setMenu(false);
            }}
          >
            {e.skipped ? <Undo2 /> : <SkipForward />} {e.skipped ? 'Unskip' : 'Skip'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={() => update((s) => removeExercise(s, id))}
          >
            <Trash2 /> Remove
          </Button>
        </div>
      )}

      {!e.skipped && (
        <>
          {previous && (
            <p className="mt-2 text-xs text-muted-foreground">
              Last time ({shortDate(previous.localDate)}):{' '}
              {previous.sets.map((s) => formatSet(s, type, units)).join(' · ')}
            </p>
          )}
          <div className="mt-3 grid gap-1" role="group" aria-label={`Sets for ${e.snapshot.name}`}>
            <div
              className={cn(
                'grid gap-1.5 px-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase',
                setGridCols(type),
              )}
              aria-hidden
            >
              <span className="text-center">Set</span>
              <span>Last</span>
              {type === 'duration' ? (
                <span className="text-center">Time</span>
              ) : (
                <>
                  <span className="text-center">
                    {type === 'bodyweight_reps' ? `+${unit}` : unit}
                  </span>
                  <span className="text-center">Reps</span>
                </>
              )}
              <span className="text-center">Done</span>
            </div>
            {e.sets.map((set, i) => (
              <SetRow
                key={set.setId}
                index={i}
                set={set}
                trackingType={type}
                units={units}
                previous={previous?.sets[i]}
                onChange={(patch) => update((s) => updateSet(s, id, set.setId, patch))}
                onToggle={() => {
                  update((s) => toggleSetDone(s, id, set.setId, previous));
                  if (!set.completed && e.restSec) onSetDone?.(e.restSec);
                }}
              />
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={e.sets.length >= MAX_SETS}
              onClick={() => update((s) => addSet(s, id, previous))}
            >
              <Plus /> Add set
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={e.sets.length <= 1}
              onClick={() => update((s) => removeLastSet(s, id))}
            >
              <Minus /> Remove set
            </Button>
          </div>
        </>
      )}
    </li>
  );
}
