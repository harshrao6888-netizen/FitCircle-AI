import {
  displayWeight,
  parseWeight,
  type UnitSystem,
  type WorkoutExercise,
  type WorkoutSet,
} from '@fitcircle/shared';
import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatClock, formatSet, setGridCols } from '../session';
import { DurationText, NumericInput } from './NumericInput';

interface Props {
  index: number;
  set: WorkoutSet;
  trackingType: WorkoutExercise['snapshot']['trackingType'];
  units: UnitSystem;
  previous?: { weightKg?: number; reps?: number; durationSec?: number };
  onChange: (patch: Partial<Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationSec'>>) => void;
  onToggle: () => void;
}

export function SetRow({ index, set, trackingType, units, previous, onChange, onToggle }: Props) {
  const n = index + 1;
  const hint = { ...previous, ...set.target };
  const done = set.completed;
  return (
    <div
      className={cn(
        'grid items-center gap-1.5 rounded-lg px-1 py-1 transition-colors',
        setGridCols(trackingType),
        done && 'bg-primary/10',
      )}
    >
      <span className="text-center text-sm font-semibold text-muted-foreground">{n}</span>
      <span className="truncate text-xs text-muted-foreground" title="Last time">
        {previous ? formatSet(previous, trackingType, units) : '—'}
      </span>
      {trackingType === 'duration' ? (
        <DurationText
          label={`Set ${n} duration`}
          value={set.durationSec}
          placeholder={hint.durationSec ? formatClock(hint.durationSec) : undefined}
          format={formatClock}
          onChange={(durationSec) => onChange({ durationSec })}
        />
      ) : (
        <>
          <NumericInput
            decimal
            label={`Set ${n} weight (${units === 'metric' ? 'kg' : 'lb'})`}
            value={set.weightKg === undefined ? undefined : displayWeight(set.weightKg, units)}
            placeholder={
              hint.weightKg !== undefined ? String(displayWeight(hint.weightKg, units)) : '—'
            }
            onChange={(v) =>
              onChange({ weightKg: v === undefined ? undefined : parseWeight(v, units) })
            }
          />
          <NumericInput
            label={`Set ${n} reps`}
            value={set.reps}
            placeholder={hint.reps !== undefined ? String(hint.reps) : '—'}
            onChange={(reps) => onChange({ reps })}
          />
        </>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`Set ${n} done`}
        onClick={onToggle}
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border-2 transition-colors',
          done
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-input hover:bg-muted',
        )}
      >
        <Check className="size-5" aria-hidden />
      </button>
    </div>
  );
}
