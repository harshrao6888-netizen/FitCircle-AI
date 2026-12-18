import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS, type Exercise } from '@fitcircle/shared';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';

export function ExerciseSummary({ exercise }: { exercise: Exercise }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium">{exercise.name}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>{MUSCLE_GROUP_LABELS[exercise.primaryMuscle]}</span>
        <span aria-hidden>·</span>
        <span>{EQUIPMENT_LABELS[exercise.equipment]}</span>
        {exercise.isCustom && <Badge variant="outline">Custom</Badge>}
      </p>
    </div>
  );
}

export function ExerciseRowContent({
  exercise,
  trailing,
}: {
  exercise: Exercise;
  trailing?: ReactNode;
}) {
  return (
    <>
      <ExerciseSummary exercise={exercise} />
      {trailing ?? <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  );
}
