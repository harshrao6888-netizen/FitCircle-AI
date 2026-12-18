import {
  displayWeight,
  RECORD_TYPE_LABELS,
  RECORD_TYPES,
  weightUnit,
  type ExerciseHistoryEntry,
  type ExerciseMetrics,
  type TrackingType,
  type UnitSystem,
} from '@fitcircle/shared';
import { LineChart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { LazyTrendChart } from '@/components/charts/LazyTrendChart';
import { EmptyState } from '@/components/EmptyState';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useExerciseHistory } from '@/features/records/api';
import { formatRecord, shortDate } from '@/features/records/format';
import { formatClock, formatSet } from '@/features/workout/session';
import { cn } from '@/utils/cn';

interface Metric {
  key: keyof ExerciseMetrics;
  label: string;
  kind: 'weight' | 'count' | 'time';
}

const METRICS: Record<TrackingType, Metric[]> = {
  weight_reps: [
    { key: 'topSetWeightKg', label: 'Top set', kind: 'weight' },
    { key: 'volumeKg', label: 'Volume', kind: 'weight' },
    { key: 'totalReps', label: 'Reps', kind: 'count' },
  ],
  bodyweight_reps: [
    { key: 'maxReps', label: 'Best set', kind: 'count' },
    { key: 'totalReps', label: 'Total reps', kind: 'count' },
  ],
  duration: [
    { key: 'maxDurationSec', label: 'Longest set', kind: 'time' },
    { key: 'totalDurationSec', label: 'Total time', kind: 'time' },
  ],
};

/** Records, a metric chart and a table of past sessions for one exercise. */
export function ExercisePerformance({
  exerciseId,
  trackingType,
  units,
}: {
  exerciseId: string;
  trackingType: TrackingType;
  units: UnitSystem;
}) {
  const history = useExerciseHistory(exerciseId);
  const metrics = METRICS[trackingType];
  const [metricKey, setMetricKey] = useState(metrics[0]!.key);
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0]!;
  const wu = weightUnit(units);

  if (history.isPending) return <Skeleton className="h-72" />;
  if (history.isError)
    return <Alert variant="error">Could not load your history for this exercise.</Alert>;

  const entries = history.data.pages.flatMap((p) => p.entries);
  const record = history.data.pages[0]?.record;
  if (!entries.length)
    return (
      <EmptyState
        icon={LineChart}
        title="No history yet"
        description="Complete a workout with this exercise to see your progress and records."
      />
    );

  const toDisplay = (v: number) =>
    metric.kind === 'weight' ? displayWeight(v, units, metric.key === 'volumeKg' ? 0 : 1) : v;
  const fmt = (v: number) =>
    metric.kind === 'weight'
      ? `${(Math.round(v * 10) / 10).toLocaleString()} ${wu}`
      : metric.kind === 'time'
        ? formatClock(v)
        : `${Math.round(v)}`;
  const points = entries
    .filter((e: ExerciseHistoryEntry) => e.metrics[metric.key] !== undefined)
    .map((e) => ({ x: e.completedAt, y: toDisplay(e.metrics[metric.key]!) }));

  return (
    <div className="grid gap-4">
      {record && (
        <Card className="gap-2 p-4">
          <h2 className="font-semibold">Personal records</h2>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {RECORD_TYPES.filter((t) => record[t]).map((t) => {
              const { sessionId, achievedAt, ...value } = record[t]!;
              return (
                <div key={t} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">{RECORD_TYPE_LABELS[t]}</dt>
                  <dd className="text-right tabular-nums">
                    <Link to={`/history/${sessionId}`} className="font-semibold hover:underline">
                      {formatRecord(t, value, units)}
                    </Link>{' '}
                    <span className="text-xs text-muted-foreground">{shortDate(achievedAt)}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Card>
      )}

      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Progress</h2>
          <div role="group" aria-label="Metric" className="flex gap-1 rounded-lg border p-1">
            {metrics.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={m.key === metric.key}
                onClick={() => setMetricKey(m.key)}
                className={cn(
                  'h-8 rounded-md px-2.5 text-xs font-medium transition-colors',
                  m.key === metric.key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <LazyTrendChart
          data={points}
          format={fmt}
          label={`${metric.label} per workout, ${points.length} workouts. Every workout is listed in the table below.`}
        />
      </Card>

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading" className="mb-2 font-semibold">
          Past workouts
        </h2>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="px-4 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Sets
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  {metric.label}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((e) => (
                <tr key={e.sessionId}>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <Link to={`/history/${e.sessionId}`} className="hover:underline">
                      {shortDate(e.localDate)}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {e.sets.map((s) => formatSet(s, e.trackingType, units)).join(', ')}
                  </td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">
                    {e.metrics[metric.key] !== undefined
                      ? fmt(toDisplay(e.metrics[metric.key]!))
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {history.hasNextPage && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage ? 'Loading…' : 'Load older workouts'}
          </Button>
        )}
      </section>
    </div>
  );
}
