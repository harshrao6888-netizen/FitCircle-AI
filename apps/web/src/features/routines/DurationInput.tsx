import { Input } from '@/components/ui/input';

/** Minutes + seconds input for duration targets (value in seconds). */
export function DurationInput({
  value,
  onChange,
  label,
  hideLegend,
}: {
  value: number | undefined;
  onChange: (sec: number | undefined) => void;
  label: string;
  hideLegend?: boolean;
}) {
  const min = value === undefined ? '' : Math.floor(value / 60);
  const sec = value === undefined ? '' : value % 60;
  const update = (m: number, s: number) => {
    const total = (Number.isNaN(m) ? 0 : m) * 60 + (Number.isNaN(s) ? 0 : s);
    onChange(total > 0 ? total : undefined);
  };
  return (
    <fieldset className="grid gap-1">
      <legend className={hideLegend ? 'sr-only' : 'mb-1 text-xs text-muted-foreground'}>
        {label}
      </legend>
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={`${label} minutes`}
          className="h-10 w-16 text-center"
          value={min}
          onChange={(e) => update(e.target.valueAsNumber, Number(sec || 0))}
        />
        <span className="text-xs text-muted-foreground">min</span>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={59}
          aria-label={`${label} seconds`}
          className="h-10 w-16 text-center"
          value={sec}
          onChange={(e) => update(Number(min || 0), e.target.valueAsNumber)}
        />
        <span className="text-xs text-muted-foreground">sec</span>
      </div>
    </fieldset>
  );
}
