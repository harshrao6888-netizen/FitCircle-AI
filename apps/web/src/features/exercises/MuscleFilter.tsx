import { MUSCLE_GROUP_LABELS, MUSCLE_GROUPS, type MuscleGroup } from '@fitcircle/shared';
import { cn } from '@/utils/cn';

/** Horizontally scrolling single-select chips; "All" clears the filter. */
export function MuscleFilter({
  value,
  onChange,
}: {
  value?: MuscleGroup;
  onChange: (m?: MuscleGroup) => void;
}) {
  const chip = (active: boolean) =>
    cn(
      'h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none',
      active ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted',
    );
  return (
    <div
      role="group"
      aria-label="Filter by muscle group"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
    >
      <button
        type="button"
        aria-pressed={!value}
        className={chip(!value)}
        onClick={() => onChange(undefined)}
      >
        All
      </button>
      {MUSCLE_GROUPS.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={value === m}
          className={chip(value === m)}
          onClick={() => onChange(m)}
        >
          {MUSCLE_GROUP_LABELS[m]}
        </button>
      ))}
    </div>
  );
}
