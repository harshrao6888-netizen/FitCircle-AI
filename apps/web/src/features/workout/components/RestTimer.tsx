import { Timer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatClock } from '../session';

export interface RestState {
  endsAt: number;
  key: number;
}

/** Countdown shown after a set is marked done. Vibrates (where supported) when rest is over. */
export function RestTimer({
  rest,
  onChange,
}: {
  rest: RestState;
  onChange: (rest: RestState | null) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.ceil((rest.endsAt - now) / 1000);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (left > 0) return;
    navigator.vibrate?.(300);
    const t = setTimeout(() => onChange(null), 4000);
    return () => clearTimeout(t);
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const adjust = (sec: number) =>
    onChange({ ...rest, endsAt: Math.max(Date.now(), rest.endsAt + sec * 1000) });

  return (
    <div
      role="timer"
      aria-live="polite"
      className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-md items-center gap-2 rounded-xl border bg-card p-2 pl-4 shadow-lg lg:bottom-6"
    >
      <Timer className="size-5 text-primary" aria-hidden />
      <span className="flex-1 text-sm font-medium">
        {left > 0 ? (
          <>
            Rest <span className="text-lg font-bold tabular-nums">{formatClock(left)}</span>
          </>
        ) : (
          'Rest over — next set!'
        )}
      </span>
      {left > 0 && (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => adjust(-15)}
            aria-label="15 seconds less"
          >
            −15
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => adjust(15)}
            aria-label="15 seconds more"
          >
            +15
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Close rest timer"
        onClick={() => onChange(null)}
      >
        <X />
      </Button>
    </div>
  );
}
