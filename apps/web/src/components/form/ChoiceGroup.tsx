import { cn } from '@/utils/cn';

interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface ChoiceGroupProps<T extends string> {
  label: string;
  value: T | undefined;
  onChange: (value: T) => void;
  choices: Choice<T>[];
  error?: string;
  columns?: 1 | 2 | 3;
}

/** Large, touch-friendly single-choice cards (radio semantics). */
export function ChoiceGroup<T extends string>({
  label,
  value,
  onChange,
  choices,
  error,
  columns = 1,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div
        role="radiogroup"
        aria-label={label}
        className={cn('grid gap-2', columns === 2 && 'grid-cols-2', columns === 3 && 'grid-cols-3')}
      >
        {choices.map((c) => {
          const selected = value === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(c.value)}
              className={cn(
                'min-h-12 rounded-lg border px-4 py-3 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none',
                selected ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted',
              )}
            >
              <span className="block text-sm font-semibold">{c.label}</span>
              {c.description && (
                <span className="mt-0.5 block text-xs text-muted-foreground">{c.description}</span>
              )}
            </button>
          );
        })}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}
