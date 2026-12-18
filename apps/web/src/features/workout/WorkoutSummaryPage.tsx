import {
  displayWeight,
  isSetDone,
  RECORD_TYPE_LABELS,
  type WorkoutSession,
} from '@fitcircle/shared';
import { ArrowLeft, PartyPopper, Pencil, SearchX, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { formatRecord } from '@/features/records/format';
import { useDeleteWorkout, useWorkout } from './api';
import { formatClock, formatSet } from './session';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

const longDate = (s: WorkoutSession) =>
  new Date(s.completedAt ?? s.startedAt).toLocaleString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  });

export function WorkoutSummaryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const justFinished = (location.state as { justFinished?: boolean } | null)?.justFinished;
  const fromHistory = location.pathname.startsWith('/history');
  const back = fromHistory
    ? { to: '/history', label: 'History' }
    : { to: '/workout', label: 'Workouts' };
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const workout = useWorkout(id);
  const del = useDeleteWorkout();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (workout.isPending) return <Skeleton className="h-96" />;
  if (workout.isError || workout.data.status === 'discarded')
    return (
      <EmptyState
        icon={SearchX}
        title="Workout not found"
        action={
          <Button asChild>
            <Link to="/workout">Back to workouts</Link>
          </Button>
        }
      />
    );
  const s = workout.data;
  if (s.status === 'in_progress') return <Navigate to="/workout/active" replace />;
  const sum = s.summary!;
  const unit = units === 'metric' ? 'kg' : 'lb';

  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 mb-3" onClick={() => navigate(back.to)}>
        <ArrowLeft /> {back.label}
      </Button>

      {justFinished && (
        <div className="mb-4 flex items-center gap-3 rounded-xl bg-primary/10 p-4 text-primary">
          <PartyPopper className="size-6 shrink-0" aria-hidden />
          <p className="font-semibold">Workout complete — nice work!</p>
        </div>
      )}

      <header className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight">{s.routine?.name ?? 'Workout'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{longDate(s)}</p>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Duration" value={formatClock(s.durationSec ?? 0)} />
        <Stat
          label={`Volume (${unit})`}
          value={displayWeight(sum.totalVolumeKg, units, 0).toLocaleString()}
        />
        <Stat label="Sets" value={String(sum.completedSets)} />
        <Stat
          label={sum.totalDurationSec && !sum.totalReps ? 'Time under work' : 'Reps'}
          value={
            sum.totalDurationSec && !sum.totalReps
              ? formatClock(sum.totalDurationSec)
              : String(sum.totalReps)
          }
        />
      </div>

      {!!sum.newPrs?.length && (
        <section
          aria-labelledby="prs-heading"
          className="mb-6 rounded-xl border border-primary/40 bg-primary/5 p-4"
        >
          <h2 id="prs-heading" className="mb-2 flex items-center gap-2 font-semibold">
            <Trophy className="size-4 text-primary" aria-hidden /> New personal records
          </h2>
          <ul className="grid gap-1.5 text-sm">
            {sum.newPrs.map((pr) => (
              <li
                key={`${pr.exerciseId}-${pr.type}`}
                className="flex flex-wrap items-baseline justify-between gap-x-3"
              >
                <span>
                  <span className="font-medium">{pr.exerciseName}</span>{' '}
                  <span className="text-muted-foreground">· {RECORD_TYPE_LABELS[pr.type]}</span>
                </span>
                <span className="tabular-nums">
                  <span className="font-semibold">{formatRecord(pr.type, pr.value, units)}</span>{' '}
                  <span className="text-xs text-muted-foreground">
                    was {formatRecord(pr.type, pr.previous, units)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="exercises-heading" className="grid gap-3">
        <h2 id="exercises-heading" className="font-semibold">
          Exercises <span className="text-muted-foreground">({sum.exercisesPerformed})</span>
        </h2>
        <ul className="grid gap-3">
          {s.exercises.map((e) => {
            const done = e.skipped
              ? []
              : e.sets.filter((x) => isSetDone(x, e.snapshot.trackingType));
            return (
              <li key={e.entryId}>
                <Card className="gap-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/exercises/${e.exerciseId}`} className="font-medium hover:underline">
                      {e.snapshot.name}
                    </Link>
                    {(e.skipped || !done.length) && (
                      <Badge variant="outline">{e.skipped ? 'Skipped' : 'No sets done'}</Badge>
                    )}
                  </div>
                  {done.length > 0 && (
                    <ol className="grid gap-1 text-sm">
                      {done.map((x, i) => (
                        <li key={x.setId} className="flex gap-3">
                          <span className="w-12 text-muted-foreground">Set {i + 1}</span>
                          <span className="tabular-nums">
                            {formatSet(x, e.snapshot.trackingType, units)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      {s.notes && (
        <section className="mt-5">
          <h2 className="mb-1 font-semibold">Notes</h2>
          <p className="text-sm whitespace-pre-wrap text-muted-foreground">{s.notes}</p>
        </section>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        <Button asChild>
          <Link to={back.to}>Done</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={`/workout/${s.sessionId}/edit`}>
            <Pencil /> Edit
          </Link>
        </Button>
        <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
          <Trash2 /> Delete
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this workout?"
        description="It will be removed from your history. This can't be undone."
        confirmLabel="Delete"
        destructive
        pending={del.isPending}
        onConfirm={() =>
          del.mutate(s.sessionId, {
            onSuccess: () => {
              toast.success('Workout deleted.');
              navigate(back.to, { replace: true });
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  );
}
