import { workoutSummary, type PreviousPerformance, type WorkoutSession } from '@fitcircle/shared';
import { CheckCheck, Dumbbell, Flag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/features/auth/useAuth';
import { useProfile } from '@/features/profile/api';
import { getApi } from '@/services/api';
import { ApiError } from '@/services/apiClient';
import { useActiveWorkout, useCompleteWorkout, useDiscardWorkout } from './api';
import { ElapsedTime } from './components/ElapsedTime';
import { LogCompletedDialog } from './components/LogCompletedDialog';
import type { LoggedTimes } from './loggedTimes';
import { RestTimer, type RestState } from './components/RestTimer';
import { SyncBadge } from './components/SyncBadge';
import { WorkoutLog } from './components/WorkoutLog';
import { useDraftStore } from './draftStore';
import { markFilledSetsDone, pendingSetCount, reconcile, type Reconciled } from './session';
import { useWorkoutSync } from './useWorkoutSync';

export function ActiveWorkoutPage() {
  const { data: user } = useSession();
  const active = useActiveWorkout();
  if (!user || active.isPending) return <Skeleton className="h-96" />;
  const offline =
    active.isError && active.error instanceof ApiError && active.error.code === 'NETWORK_ERROR';
  if (active.isError && !offline)
    return <Alert variant="error">Could not load your workout. Please try again.</Alert>;
  return (
    <Resolver
      userId={user.userId}
      server={offline ? undefined : (active.data?.session ?? null)}
      previous={active.data?.previousPerformance ?? {}}
    />
  );
}

/** Decides once, on load, between the server copy and this device's draft. */
function Resolver({
  userId,
  server,
  previous,
}: {
  userId: string;
  server: WorkoutSession | null | undefined;
  previous: Record<string, PreviousPerformance>;
}) {
  const clearDraft = useDraftStore((s) => s.clearDraft);
  const [decision, setDecision] = useState<Reconciled>(() =>
    reconcile(useDraftStore.getState().draft, server, userId),
  );

  if (decision.kind === 'none') {
    if (server === null) clearDraft();
    return (
      <EmptyState
        icon={Dumbbell}
        title="No workout in progress"
        description={
          server === undefined
            ? "You're offline and there is no workout saved on this device."
            : undefined
        }
        action={
          <Button asChild>
            <Link to="/workout">Go to workouts</Link>
          </Button>
        }
      />
    );
  }
  if (decision.kind === 'conflict') {
    return (
      <Card className="gap-4">
        <h1 className="text-lg font-semibold">This workout was changed on another device</h1>
        <p className="text-sm text-muted-foreground">
          This device has changes that weren't saved, and a newer version was saved elsewhere. Which
          one do you want to keep?
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDecision({ kind: 'draft', session: decision.draft })}>
            Keep this device's
          </Button>
          <Button
            variant="outline"
            onClick={() => setDecision({ kind: 'server', session: decision.server })}
          >
            Use the other version
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <ActiveWorkoutView
      key={decision.session.sessionId}
      userId={userId}
      initial={decision.session}
      initiallyDirty={decision.kind === 'draft'}
      previous={previous}
    />
  );
}

function ActiveWorkoutView({
  userId,
  initial,
  initiallyDirty,
  previous,
}: {
  userId: string;
  initial: WorkoutSession;
  initiallyDirty: boolean;
  previous: Record<string, PreviousPerformance>;
}) {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const active = useActiveWorkout();
  const prev = active.data?.previousPerformance ?? previous;
  const sync = useWorkoutSync(userId, initial, initiallyDirty);
  const { session, status } = sync;
  const clearDraft = useDraftStore((s) => s.clearDraft);
  const complete = useCompleteWorkout();
  const discard = useDiscardWorkout();
  const [rest, setRest] = useState<RestState | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [logCompleted, setLogCompleted] = useState(false);
  const [resolving, setResolving] = useState(false);
  const pending = pendingSetCount(session);

  const loadServer = async () =>
    (await getApi().get<WorkoutSession>(`/workouts/${session.sessionId}`)).data;

  const resolveConflict = async (keepMine: boolean) => {
    setResolving(true);
    try {
      const server = await loadServer();
      sync.resolve(keepMine ? { ...sync.current(), version: server.version } : server, keepMine);
    } catch {
      toast.error('Could not reach the server. Try again in a moment.');
    } finally {
      setResolving(false);
    }
  };

  /** `times` is given when the workout is logged after training ("Already done?"). */
  const finish = async (times?: LoggedTimes) => {
    if (times) sync.update(markFilledSetsDone);
    await sync.flush();
    if (sync.isDirty()) {
      toast.error("Your latest changes aren't saved yet. Check your connection and try again.");
      return;
    }
    try {
      const done = await complete.mutateAsync({
        id: session.sessionId,
        expectedVersion: sync.current().version,
        times,
      });
      clearDraft(session.sessionId);
      navigate(`/workout/${done.sessionId}/summary`, {
        replace: true,
        state: { justFinished: true },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not finish the workout.');
    } finally {
      setConfirmFinish(false);
      setLogCompleted(false);
    }
  };

  const doDiscard = async () => {
    try {
      await discard.mutateAsync(session.sessionId);
      clearDraft(session.sessionId);
      toast.success('Workout discarded.');
      navigate('/workout', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not discard the workout.');
    }
  };

  return (
    <>
      <header className="sticky top-14 z-20 -mx-4 -mt-6 mb-4 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur lg:top-0 lg:-mx-8 lg:px-8">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{session.routine?.name ?? 'Workout'}</h1>
          <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <ElapsedTime since={session.startedAt} />
            <SyncBadge status={status} />
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => setLogCompleted(true)}
          disabled={complete.isPending}
        >
          <CheckCheck /> Already done?
        </Button>
        <Button
          onClick={() => (pending ? setConfirmFinish(true) : void finish())}
          disabled={complete.isPending}
        >
          <Flag /> Finish
        </Button>
      </header>

      {status === 'conflict' && (
        <Alert variant="error" className="mb-4">
          <p>This workout was saved from another device. Which version do you want to keep?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" disabled={resolving} onClick={() => void resolveConflict(true)}>
              Keep this device's
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={resolving}
              onClick={() => void resolveConflict(false)}
            >
              Use the other version
            </Button>
          </div>
        </Alert>
      )}
      {status === 'ended' && (
        <Alert variant="error" className="mb-4">
          <p>This workout was finished or discarded on another device.</p>
          <Button
            size="sm"
            className="mt-2"
            onClick={() => {
              clearDraft(session.sessionId);
              navigate('/workout', { replace: true });
            }}
          >
            Back to workouts
          </Button>
        </Alert>
      )}
      {status === 'error' && (
        <Alert variant="error" className="mb-4">
          <p>Your last change couldn't be saved: {sync.lastError}</p>
          <Button
            size="sm"
            className="mt-2"
            disabled={resolving}
            onClick={() => void resolveConflict(false)}
          >
            Reload the saved version
          </Button>
        </Alert>
      )}

      <WorkoutLog
        session={session}
        units={units}
        previous={prev}
        update={sync.update}
        onSetDone={(sec) => setRest({ endsAt: Date.now() + sec * 1000, key: Date.now() })}
        onExercisesAdded={() => {
          // Save first so the server knows the new exercises, then load their last performance.
          void sync.flush().then(() => active.refetch());
        }}
      />

      <div className="mt-8 mb-24 flex justify-center">
        <Button
          variant="ghost"
          className="text-destructive"
          onClick={() => setConfirmDiscard(true)}
        >
          <Trash2 /> Discard workout
        </Button>
      </div>

      {rest && <RestTimer key={rest.key} rest={rest} onChange={setRest} />}

      <ConfirmDialog
        open={confirmFinish}
        onOpenChange={setConfirmFinish}
        title="Finish workout?"
        description={`${pending} ${pending === 1 ? "set isn't" : "sets aren't"} marked done and won't be counted.`}
        confirmLabel="Finish"
        pending={complete.isPending}
        onConfirm={() => void finish()}
      />
      <LogCompletedDialog
        open={logCompleted}
        onOpenChange={setLogCompleted}
        pending={complete.isPending}
        setsToSave={workoutSummary(markFilledSetsDone(session).exercises).completedSets}
        onSave={(times) => void finish(times)}
      />
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard this workout?"
        description="Nothing from this session will be saved to your history."
        confirmLabel="Discard"
        destructive
        pending={discard.isPending}
        onConfirm={() => void doDiscard()}
      />
    </>
  );
}
