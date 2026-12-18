import type { WorkoutSession } from '@fitcircle/shared';
import { ArrowLeft, SearchX } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { ApiError } from '@/services/apiClient';
import { useSaveCompletedWorkout, useWorkout } from './api';
import { WorkoutLog } from './components/WorkoutLog';
import { toUpdateBody } from './session';

/** Edit a completed workout. Saved explicitly (no autosave); history is recalculated by the API. */
export function EditWorkoutPage() {
  const { id } = useParams();
  const workout = useWorkout(id);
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
  if (workout.data.status === 'in_progress') return <Navigate to="/workout/active" replace />;
  return <Editor key={workout.data.version} initial={workout.data} />;
}

function Editor({ initial }: { initial: WorkoutSession }) {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const save = useSaveCompletedWorkout(initial.sessionId);
  const [session, setSession] = useState(initial);
  const saved = useRef(false);
  const dirty = session !== initial;
  const blocker = useBlocker(() => dirty && !saved.current);
  const summaryPath = `/workout/${initial.sessionId}/summary`;

  const onSave = async () => {
    try {
      await save.mutateAsync(toUpdateBody(session));
      saved.current = true;
      toast.success('Workout updated.');
      navigate(summaryPath, { replace: true });
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.code === 'VERSION_CONFLICT'
          ? 'This workout was changed elsewhere. Reload the page to edit the latest version.'
          : err instanceof Error
            ? err.message
            : 'Could not save the workout.',
      );
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 mb-3"
        onClick={() => navigate(summaryPath)}
      >
        <ArrowLeft /> Summary
      </Button>
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Edit workout</h1>
      <p className="mb-5 text-sm text-muted-foreground">
        {initial.routine?.name ?? 'Workout'} · {initial.localDate}
      </p>

      <WorkoutLog
        session={session}
        units={profile?.unitSystem ?? 'metric'}
        previous={{}}
        update={(fn) => setSession(fn)}
      />

      <div className="sticky bottom-20 z-10 mt-6 flex justify-end gap-2 rounded-xl border bg-background/95 p-3 backdrop-blur lg:bottom-4">
        <Button variant="outline" onClick={() => navigate(summaryPath)} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={() => void onSave()} disabled={!dirty || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </div>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Discard changes?"
        description="Your edits to this workout haven't been saved."
        confirmLabel="Discard"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}
