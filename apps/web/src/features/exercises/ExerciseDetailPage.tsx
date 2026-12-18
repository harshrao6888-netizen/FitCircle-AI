import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS, TRACKING_TYPE_LABELS } from '@fitcircle/shared';
import { ArrowLeft, Archive, Pencil, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/apiClient';
import { useArchiveExercise, useExercise } from './api';
import { useProfile } from '@/features/profile/api';
import { ExerciseFormDialog } from './ExerciseFormDialog';
import { ExercisePerformance } from './ExercisePerformance';

export function ExerciseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: exercise, isPending, isError } = useExercise(id);
  const { data: profile } = useProfile();
  const archive = useArchiveExercise();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (isPending) return <Skeleton className="h-64" />;
  if (isError || !exercise)
    return (
      <EmptyState
        icon={SearchX}
        title="Exercise not found"
        action={
          <Button asChild>
            <Link to="/exercises">Back to library</Link>
          </Button>
        }
      />
    );

  const onArchive = async () => {
    try {
      await archive.mutateAsync(exercise.exerciseId);
      toast.success('Exercise archived. Existing routines and history keep it.');
      navigate('/exercises', { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not archive the exercise.');
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 mb-3" onClick={() => navigate(-1)}>
        <ArrowLeft /> Back
      </Button>
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">{exercise.name}</h1>
          {exercise.isCustom && <Badge variant="outline">Custom</Badge>}
          {exercise.archived && <Badge variant="secondary">Archived</Badge>}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {MUSCLE_GROUP_LABELS[exercise.primaryMuscle]} · {EQUIPMENT_LABELS[exercise.equipment]} ·{' '}
          {TRACKING_TYPE_LABELS[exercise.trackingType]}
        </p>
      </header>
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>How to do it</CardTitle>
          </CardHeader>
          <p className="text-sm leading-relaxed">
            {exercise.instructions || 'No instructions added.'}
          </p>
          {exercise.secondaryMuscles.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Also works</p>
              <div className="flex flex-wrap gap-1.5">
                {exercise.secondaryMuscles.map((m) => (
                  <Badge key={m} variant="secondary">
                    {MUSCLE_GROUP_LABELS[m]}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </Card>
        <ExercisePerformance
          exerciseId={exercise.exerciseId}
          trackingType={exercise.trackingType}
          units={profile?.unitSystem ?? 'metric'}
        />
        {exercise.isCustom && !exercise.archived && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => setConfirming(true)}
            >
              <Archive /> Archive
            </Button>
          </div>
        )}
      </div>
      <ExerciseFormDialog open={editing} onOpenChange={setEditing} exercise={exercise} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Archive this exercise?"
        description="It will be hidden from the library. Routines and workout history that use it are not affected."
        confirmLabel="Archive"
        destructive
        pending={archive.isPending}
        onConfirm={onArchive}
      />
    </>
  );
}
