import { MUSCLE_GROUP_LABELS, weightUnit, type UnitSystem } from '@fitcircle/shared';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';
import { DurationInput } from './DurationInput';
import { addSet, MAX_SETS, removeSet, updateSet, type EditorEntry } from './editor';

interface Props {
  entry: EditorEntry;
  index: number;
  count: number;
  units: UnitSystem;
  error?: string;
  onChange: (next: EditorEntry) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

const REST_OPTIONS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
const restLabel = (s: number) =>
  s === 0
    ? 'None'
    : s < 60
      ? `${s}s`
      : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;

function NumberCell(props: {
  label: string;
  value?: number;
  onChange: (v?: number) => void;
  decimal?: boolean;
  placeholder?: string;
}) {
  return (
    <Input
      type="number"
      inputMode={props.decimal ? 'decimal' : 'numeric'}
      step={props.decimal ? '0.5' : '1'}
      min={0}
      aria-label={props.label}
      className="h-11 text-center"
      placeholder={props.placeholder}
      value={props.value ?? ''}
      onChange={(e) =>
        props.onChange(Number.isNaN(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)
      }
    />
  );
}

export function RoutineEntryCard({
  entry,
  index,
  count,
  units,
  error,
  onChange,
  onMove,
  onRemove,
}: Props) {
  const isDuration = entry.trackingType === 'duration';
  const unit = weightUnit(units);
  const weightHeader = entry.trackingType === 'bodyweight_reps' ? `+${unit}` : unit;
  const cols = isDuration ? 'grid-cols-[2.5rem_1fr_2.75rem]' : 'grid-cols-[2.5rem_1fr_1fr_2.75rem]';

  return (
    <li className={cn('rounded-xl border bg-card p-4', error && 'border-destructive')}>
      <div className="flex items-start gap-2">
        <span
          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold"
          aria-hidden
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{entry.exerciseName}</p>
          <p className="text-xs text-muted-foreground">
            {MUSCLE_GROUP_LABELS[entry.primaryMuscle]}
          </p>
        </div>
        <div className="flex shrink-0">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Move ${entry.exerciseName} up`}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowUp />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Move ${entry.exerciseName} down`}
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            <ArrowDown />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${entry.exerciseName}`}
            className="text-destructive"
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="mt-3 grid gap-2" role="group" aria-label={`Sets for ${entry.exerciseName}`}>
        <div
          className={cn(
            'grid items-center gap-2 px-0.5 text-xs font-medium text-muted-foreground',
            cols,
          )}
        >
          <span className="text-center">Set</span>
          {isDuration ? (
            <span>Duration</span>
          ) : (
            <>
              <span className="text-center">Reps</span>
              <span className="text-center">{weightHeader}</span>
            </>
          )}
          <span />
        </div>
        {entry.sets.map((set, i) => (
          <div key={set.key} className={cn('grid items-center gap-2', cols)}>
            <span className="text-center text-sm font-semibold text-muted-foreground">{i + 1}</span>
            {isDuration ? (
              <DurationInput
                label={`Set ${i + 1} duration`}
                hideLegend
                value={set.durationSec}
                onChange={(v) => onChange(updateSet(entry, set.key, { durationSec: v }))}
              />
            ) : (
              <>
                <NumberCell
                  label={`Set ${i + 1} reps`}
                  value={set.reps}
                  onChange={(v) => onChange(updateSet(entry, set.key, { reps: v }))}
                />
                <NumberCell
                  label={`Set ${i + 1} weight (${unit})`}
                  decimal
                  placeholder="—"
                  value={set.weight}
                  onChange={(v) => onChange(updateSet(entry, set.key, { weight: v }))}
                />
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove set ${i + 1}`}
              disabled={entry.sets.length <= 1}
              onClick={() => onChange(removeSet(entry, set.key))}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          className="mt-1 justify-self-start"
          disabled={entry.sets.length >= MAX_SETS}
          onClick={() => onChange(addSet(entry))}
        >
          <Plus /> Add set
        </Button>
      </div>

      <label className="mt-3 flex items-center gap-2 text-sm">
        <span className="text-xs text-muted-foreground">Rest between sets</span>
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={entry.restSec}
          onChange={(e) => onChange({ ...entry, restSec: Number(e.target.value) })}
        >
          {[...new Set([...REST_OPTIONS, entry.restSec])]
            .sort((a, b) => a - b)
            .map((s) => (
              <option key={s} value={s}>
                {restLabel(s)}
              </option>
            ))}
        </select>
      </label>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
