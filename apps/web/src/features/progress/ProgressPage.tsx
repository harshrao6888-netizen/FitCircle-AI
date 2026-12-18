import {
  displayLength,
  displayWeight,
  lengthUnit,
  PROGRESS_RANGES,
  weightUnit,
  type ProgressEntry,
  type ProgressRange,
  type UnitSystem,
} from '@fitcircle/shared';
import { ChevronRight, History, Pencil, Plus, Scale, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { LazyTrendChart } from '@/components/charts/LazyTrendChart';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { shortDate } from '@/features/records/format';
import { localDateIn } from '@/utils/date';
import { cn } from '@/utils/cn';
import { useDeleteProgress, useProgress } from './api';
import { ProgressEntryDialog } from './ProgressEntryDialog';

const RANGE_LABELS: Record<ProgressRange, string> = {
  '1w': '1W',
  '1m': '1M',
  '3m': '3M',
  all: 'All',
};

const signed = (n: number, digits = 1) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function measurementsText(e: ProgressEntry, units: UnitSystem) {
  const u = lengthUnit(units);
  return (
    [
      ['Chest', e.chestCm],
      ['Waist', e.waistCm],
      ['Arm', e.armCm],
    ] as const
  )
    .filter(([, v]) => v !== undefined)
    .map(([l, v]) => `${l} ${displayLength(v!, units)} ${u}`)
    .join(' · ');
}

export function ProgressPage() {
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const wu = weightUnit(units);
  const today = localDateIn(profile?.timezone);
  const [range, setRange] = useState<ProgressRange>('3m');
  const progress = useProgress(range);
  const del = useDeleteProgress();
  const [dialog, setDialog] = useState<{ entry?: ProgressEntry } | null>(null);
  const [toDelete, setToDelete] = useState<ProgressEntry>();
  const w = (kg: number) => `${displayWeight(kg, units)} ${wu}`;

  const data = progress.data;
  const stats = data?.stats;
  // Show the onboarding weight as the first point when it falls inside the period.
  const weightPoints = data
    ? [
        ...(stats &&
        (!data.from || stats.startingWeightDate >= data.from) &&
        !data.entries.some((e) => e.date === stats.startingWeightDate)
          ? [{ x: stats.startingWeightDate, y: displayWeight(stats.startingWeightKg, units) }]
          : []),
        ...data.entries.map((e) => ({ x: e.date, y: displayWeight(e.weightKg, units) })),
      ]
    : [];
  const measurementSeries = (['chestCm', 'waistCm', 'armCm'] as const)
    .map((key) => ({
      key,
      label: { chestCm: 'Chest', waistCm: 'Waist', armCm: 'Arm' }[key],
      points: (data?.entries ?? [])
        .filter((e) => e[key] !== undefined)
        .map((e) => ({ x: e.date, y: displayLength(e[key]!, units) })),
    }))
    .filter((s) => s.points.length > 0);

  return (
    <>
      <PageHeader
        title="Progress"
        subtitle="Body weight, measurements and personal records"
        actions={
          <Button onClick={() => setDialog({})}>
            <Plus /> Log weight
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Link
          to="/records"
          className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/60"
        >
          <Trophy className="size-5 text-primary" aria-hidden />
          <span className="flex-1 font-medium">Personal records</span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
        <Link
          to="/history"
          className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/60"
        >
          <History className="size-5 text-primary" aria-hidden />
          <span className="flex-1 font-medium">Workout history</span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
      </div>

      {progress.isError ? (
        <Alert variant="error">Could not load your progress. Please try again later.</Alert>
      ) : !stats ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Current weight"
              value={w(stats.currentWeightKg)}
              hint={shortDate(stats.currentWeightDate)}
            />
            <Stat
              label="Starting weight"
              value={w(stats.startingWeightKg)}
              hint={shortDate(stats.startingWeightDate)}
            />
            <Stat
              label="Weight change"
              value={`${signed(displayWeight(stats.changeKg, units))} ${wu}`}
              hint={`${signed(stats.changePct)}% since start`}
            />
            <Stat
              label="Target weight"
              value={stats.targetWeightKg !== undefined ? w(stats.targetWeightKg) : '—'}
              hint={
                stats.toTargetKg !== undefined
                  ? stats.toTargetKg === 0
                    ? 'Target reached'
                    : `${Math.abs(displayWeight(stats.toTargetKg, units))} ${wu} to go`
                  : 'Set one in your profile'
              }
            />
          </div>

          <div
            role="group"
            aria-label="Period"
            className="flex gap-1 self-start rounded-lg border p-1"
          >
            {PROGRESS_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                onClick={() => setRange(r)}
                className={cn(
                  'h-9 min-w-12 rounded-md px-3 text-sm font-medium transition-colors',
                  range === r
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {RANGE_LABELS[r]}
              </button>
            ))}
          </div>

          <Card className="gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Weight</h2>
              {stats.periodChangeKg !== undefined && (
                <p className="text-sm text-muted-foreground">
                  {signed(displayWeight(stats.periodChangeKg, units))} {wu} in this period
                </p>
              )}
            </div>
            {weightPoints.length ? (
              <LazyTrendChart
                data={weightPoints}
                format={(v) => `${Math.round(v * 10) / 10} ${wu}`}
                reference={
                  stats.targetWeightKg !== undefined
                    ? { y: displayWeight(stats.targetWeightKg, units), label: 'Target' }
                    : undefined
                }
                label={`Weight over the selected period, ${weightPoints.length} entries. All values are listed below.`}
              />
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No entries in this period.
              </p>
            )}
            {weightPoints.length === 1 && (
              <p className="text-xs text-muted-foreground">
                Log your weight regularly to see a trend.
              </p>
            )}
          </Card>

          {measurementSeries.length > 0 && (
            <section aria-labelledby="measurements-heading">
              <h2 id="measurements-heading" className="mb-3 font-semibold">
                Measurements
              </h2>
              <div className="grid gap-3 md:grid-cols-3">
                {measurementSeries.map((s) => (
                  <Card key={s.key} className="gap-1 p-4">
                    <h3 className="text-sm font-medium">{s.label}</h3>
                    <LazyTrendChart
                      data={s.points}
                      height={140}
                      format={(v) => `${Math.round(v * 10) / 10} ${lengthUnit(units)}`}
                      label={`${s.label} measurement over the selected period. All values are listed below.`}
                    />
                  </Card>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="entries-heading">
            <h2 id="entries-heading" className="mb-3 font-semibold">
              Entries
            </h2>
            {data!.entries.length === 0 ? (
              <EmptyState
                icon={Scale}
                title="No entries in this period"
                description="Log your weight to track how it changes over time."
                action={
                  <Button onClick={() => setDialog({})}>
                    <Plus /> Log weight
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {[...data!.entries].reverse().map((e) => (
                  <li key={e.date} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium tabular-nums">
                        {w(e.weightKg)}{' '}
                        <span className="ml-1 text-sm font-normal text-muted-foreground">
                          {shortDate(e.date)}
                        </span>
                      </p>
                      {(measurementsText(e, units) || e.notes) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {[measurementsText(e, units), e.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit entry for ${e.date}`}
                      onClick={() => setDialog({ entry: e })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      aria-label={`Delete entry for ${e.date}`}
                      onClick={() => setToDelete(e)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <ProgressEntryDialog
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        units={units}
        today={today}
        entry={dialog?.entry}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(undefined)}
        title="Delete this entry?"
        description={
          toDelete ? `${w(toDelete.weightKg)} on ${shortDate(toDelete.date)} will be removed.` : ''
        }
        confirmLabel="Delete"
        destructive
        pending={del.isPending}
        onConfirm={() =>
          toDelete &&
          del.mutate(toDelete.date, {
            onSuccess: () => {
              toast.success('Entry deleted.');
              setToDelete(undefined);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  );
}
