import { WEEKDAY_LABELS, WEEKDAYS, type DayActivity } from '@fitcircle/shared';
import { cn } from '@/utils/cn';

const describe = (d: DayActivity) =>
  d.workouts === 0
    ? 'No workouts'
    : `${d.workouts} workout${d.workouts > 1 ? 's' : ''} · ${d.minutes} min`;

/**
 * Training minutes per day this week (Mon–Sun): one series in --chart-1, bars anchored to
 * the baseline, workout counts as direct labels, a hover tooltip per day and a table for
 * screen readers (the visual bars are hidden from assistive technology). Plain HTML so the home page doesn't load the chart library.
 */
export function WeekChart({ days, today }: { days: DayActivity[]; today: string }) {
  const max = Math.max(...days.map((d) => d.minutes), 1);
  return (
    <figure>
      <div className="flex h-36 items-end gap-2 border-b border-border" aria-hidden>
        {days.map((d, i) => {
          const pct = d.minutes ? Math.max(6, (d.minutes / max) * 100) : 0;
          return (
            <div
              key={d.date}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
            >
              {d.workouts > 0 && (
                <span className="mb-1 text-xs font-medium tabular-nums text-muted-foreground">
                  {d.workouts}
                </span>
              )}
              {pct > 0 ? (
                <div
                  className="w-full max-w-8 rounded-t-[4px] bg-chart-1"
                  style={{ height: `${pct}%` }}
                />
              ) : d.workouts > 0 ? (
                // A logged workout without a duration still gets a visible mark.
                <div className="h-1 w-full max-w-8 rounded-t-[4px] bg-chart-1" />
              ) : null}
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block"
              >
                {WEEKDAY_LABELS[WEEKDAYS[i]!].short}: {describe(d)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-2" aria-hidden>
        {days.map((d, i) => (
          <span
            key={d.date}
            className={cn(
              'flex-1 text-center text-xs text-muted-foreground',
              d.date === today && 'font-semibold text-foreground',
            )}
          >
            {WEEKDAY_LABELS[WEEKDAYS[i]!].short}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 text-xs text-muted-foreground">
        Training minutes per day; the number above a bar is the workouts that day.
      </figcaption>
      <table className="sr-only">
        <caption>Workouts and training minutes this week</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Workouts</th>
            <th scope="col">Minutes</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d.date}>
              <th scope="row">{WEEKDAY_LABELS[WEEKDAYS[i]!].long}</th>
              <td>{d.workouts}</td>
              <td>{d.minutes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
