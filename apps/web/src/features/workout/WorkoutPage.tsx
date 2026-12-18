import { WEEKDAY_LABELS, WEEKDAYS, type Routine } from '@fitcircle/shared';
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  History,
  Play,
  Plus,
  Timer,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { useArchiveRoutine, useDuplicateRoutine, useRoutines } from '@/features/routines/api';
import { dayOwners, isoWeekdayIn } from '@/features/routines/editor';
import { RoutineCard } from '@/features/routines/RoutineCard';
import { ApiError } from '@/services/apiClient';
import { cn } from '@/utils/cn';
import { useActiveWorkout, useStartWorkout } from './api';

function TodayCard({
  routine,
  onStart,
  starting,
  blocked,
}: {
  routine?: Routine;
  onStart: (routineId?: string) => void;
  starting: boolean;
  blocked: boolean;
}) {
  return (
    <Card className="gap-3">
      <p className="text-sm font-medium text-muted-foreground">Today</p>
      {routine ? (
        <>
          <div>
            <p className="text-xl font-bold">{routine.name}</p>
            <p className="text-sm text-muted-foreground">
              {routine.exercises.length} exercises ·{' '}
              {routine.exercises.reduce((n, e) => n + e.sets.length, 0)} sets
            </p>
          </div>
          <Button
            size="lg"
            disabled={starting || blocked}
            onClick={() => onStart(routine.routineId)}
          >
            <Play /> Start workout
          </Button>
        </>
      ) : (
        <p className="text-lg font-semibold">Rest day — nothing scheduled.</p>
      )}
      <Button
        variant={routine ? 'ghost' : 'outline'}
        disabled={starting || blocked}
        onClick={() => onStart()}
      >
        <Plus /> Start an empty workout
      </Button>
    </Card>
  );
}

export function WorkoutPage() {
  const { data: profile } = useProfile();
  const [showArchived, setShowArchived] = useState(false);
  const active = useRoutines('active');
  const archived = useRoutines('archived');
  const duplicate = useDuplicateRoutine();
  const archive = useArchiveRoutine();
  const [toArchive, setToArchive] = useState<Routine>();
  const navigate = useNavigate();
  const activeWorkout = useActiveWorkout();
  const start = useStartWorkout();
  const inProgress = activeWorkout.data?.session;

  const onStart = (routineId?: string) =>
    start.mutate(routineId, {
      onSuccess: () => navigate('/workout/active'),
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'ACTIVE_WORKOUT_EXISTS') {
          toast.info('You already have a workout in progress.');
          void activeWorkout.refetch();
          navigate('/workout/active');
        } else toast.error(e.message);
      },
    });

  const today = useMemo(
    () => isoWeekdayIn(profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone),
    [profile?.timezone],
  );
  const owners = useMemo(() => dayOwners(active.data ?? []), [active.data]);
  const todayRoutine = active.data?.find((r) => r.scheduledDays.includes(today));
  const list = showArchived ? archived : active;

  const onDuplicate = (r: Routine) =>
    duplicate.mutate(r.routineId, {
      onSuccess: () => {
        toast.success(`Created “${r.name} (copy)”.`);
        setShowArchived(false);
      },
      onError: (e) => toast.error(e.message),
    });

  return (
    <>
      <PageHeader
        title="Workout"
        subtitle="Your routines and weekly plan"
        actions={
          <Button asChild>
            <Link to="/routines/new">
              <Plus /> New routine
            </Link>
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-5">
          {inProgress && (
            <Link
              to="/workout/active"
              className="flex items-center gap-3 rounded-xl border border-primary bg-primary/10 p-4 transition-colors hover:bg-primary/15"
            >
              <Timer className="size-6 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Workout in progress</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {inProgress.routine?.name ?? 'Workout'} · tap to resume
                </span>
              </span>
              <Play className="size-5 text-primary" aria-hidden />
            </Link>
          )}
          {active.isPending ? (
            <Skeleton className="h-36" />
          ) : (
            <TodayCard
              routine={todayRoutine}
              onStart={onStart}
              starting={start.isPending}
              blocked={!!inProgress || activeWorkout.isPending}
            />
          )}

          <section aria-labelledby="week-heading">
            <h2 id="week-heading" className="mb-3 flex items-center gap-2 font-semibold">
              <CalendarDays className="size-4" aria-hidden /> This week
            </h2>
            <ol className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d) => {
                const name = owners.get(d);
                return (
                  <li
                    key={d}
                    className={cn(
                      'flex min-h-20 flex-col items-center gap-1 rounded-lg border p-1.5 text-center',
                      d === today && 'border-primary ring-1 ring-primary',
                    )}
                    aria-current={d === today ? 'date' : undefined}
                  >
                    <span className="text-xs font-semibold">{WEEKDAY_LABELS[d].short}</span>
                    <span
                      className={cn(
                        'line-clamp-3 text-[11px] leading-tight break-words',
                        !name && 'text-muted-foreground',
                      )}
                    >
                      {name ?? 'Rest'}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="routines-heading">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="routines-heading" className="font-semibold">
                {showArchived ? 'Archived routines' : 'My routines'}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>
                {showArchived ? 'Show active' : 'Show archived'}
              </Button>
            </div>
            {list.isPending ? (
              <div className="grid gap-3">
                <Skeleton className="h-24" />
                <Skeleton className="h-24" />
              </div>
            ) : list.isError ? (
              <Alert variant="error">Could not load routines. Please try again later.</Alert>
            ) : list.data.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title={showArchived ? 'No archived routines' : 'No routines yet'}
                description={
                  showArchived
                    ? undefined
                    : 'Create a routine like “Push day” and schedule it on the days you train.'
                }
                action={
                  showArchived ? undefined : (
                    <Button asChild>
                      <Link to="/routines/new">
                        <Plus /> Create your first routine
                      </Link>
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="grid gap-3">
                {list.data.map((r) => (
                  <RoutineCard
                    key={r.routineId}
                    routine={r}
                    busy={duplicate.isPending || archive.isPending}
                    onDuplicate={() => onDuplicate(r)}
                    onStart={showArchived || inProgress ? undefined : () => onStart(r.routineId)}
                    onArchive={showArchived ? undefined : () => setToArchive(r)}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-3">
          <Card className="gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <BookOpen className="size-4" aria-hidden /> Exercise library
            </div>
            <p className="text-sm text-muted-foreground">
              Browse exercises, view instructions and add your own.
            </p>
            <Button variant="outline" asChild>
              <Link to="/exercises">Open library</Link>
            </Button>
          </Card>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <Button variant="outline" asChild className="h-12 justify-start">
              <Link to="/history">
                <History /> History
              </Link>
            </Button>
            <Button variant="outline" asChild className="h-12 justify-start">
              <Link to="/records">
                <Trophy /> Records
              </Link>
            </Button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={!!toArchive}
        onOpenChange={(o) => !o && setToArchive(undefined)}
        title={`Archive “${toArchive?.name ?? ''}”?`}
        description="It will be removed from your schedule. Past workouts are kept, and you can restore it as a copy later."
        confirmLabel="Archive"
        destructive
        pending={archive.isPending}
        onConfirm={() =>
          toArchive &&
          archive.mutate(toArchive.routineId, {
            onSuccess: () => {
              toast.success('Routine archived.');
              setToArchive(undefined);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  );
}
