import { displayWeight, weightUnit, type WorkoutListItem } from '@fitcircle/shared';
import { ArrowLeft, ChevronRight, History, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { formatClock } from '@/features/workout/session';
import { useWorkoutHistory } from './api';

const monthOf = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const dayOf = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

function groupByMonth(items: WorkoutListItem[]) {
  const groups: { month: string; items: WorkoutListItem[] }[] = [];
  for (const w of items) {
    const month = monthOf(w.localDate);
    const last = groups.at(-1);
    if (last?.month === month) last.items.push(w);
    else groups.push({ month, items: [w] });
  }
  return groups;
}

export function HistoryPage() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const invalid = !!from && !!to && from > to;
  const history = useWorkoutHistory(
    invalid ? {} : { from: from || undefined, to: to || undefined },
  );
  const items = history.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = !!(from || to);

  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 mb-3" onClick={() => navigate('/workout')}>
        <ArrowLeft /> Workouts
      </Button>
      <h1 className="mb-5 text-2xl font-bold tracking-tight">Workout history</h1>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="from">From</Label>
          <Input
            id="from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className="w-40"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="to">To</Label>
          <Input
            id="to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            className="w-40"
          />
        </div>
        {filtered && (
          <Button variant="ghost" onClick={() => (setFrom(''), setTo(''))}>
            <X /> Clear
          </Button>
        )}
      </div>
      {invalid && (
        <p className="mb-4 text-sm text-destructive">“From” must be on or before “To”.</p>
      )}

      {history.isPending ? (
        <div className="grid gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : history.isError ? (
        <Alert variant="error">Could not load your history. Please try again later.</Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title={filtered ? 'No workouts in these dates' : 'No workouts yet'}
          description={
            filtered ? 'Try a wider date range.' : 'Finished workouts will show up here.'
          }
        />
      ) : (
        <div className="grid gap-6">
          {groupByMonth(items).map((g) => (
            <section key={g.month} aria-label={g.month}>
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{g.month}</h2>
              <ul className="divide-y rounded-xl border bg-card">
                {g.items.map((w) => (
                  <li key={w.sessionId}>
                    <Link
                      to={`/history/${w.sessionId}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60"
                    >
                      <span className="w-20 shrink-0 text-sm text-muted-foreground">
                        {dayOf(w.localDate)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {w.routine?.name ?? 'Workout'}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[
                            w.durationSec !== undefined && formatClock(w.durationSec),
                            w.summary && `${w.summary.completedSets} sets`,
                            w.summary?.totalVolumeKg &&
                              `${displayWeight(w.summary.totalVolumeKg, units, 0).toLocaleString()} ${weightUnit(units)}`,
                            w.summary?.newPrs?.length &&
                              `${w.summary.newPrs.length} PR${w.summary.newPrs.length > 1 ? 's' : ''}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {w.exerciseNames.join(', ')}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {history.hasNextPage && (
            <Button
              variant="outline"
              className="justify-self-center"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
