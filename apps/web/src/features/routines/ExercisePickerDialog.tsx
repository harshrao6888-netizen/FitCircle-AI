import type { Exercise, MuscleGroup } from '@fitcircle/shared';
import { Check, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useExercises } from '@/features/exercises/api';
import { ExerciseFormDialog } from '@/features/exercises/ExerciseFormDialog';
import { ExerciseSummary } from '@/features/exercises/ExerciseRow';
import { MuscleFilter } from '@/features/exercises/MuscleFilter';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { cn } from '@/utils/cn';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (exercises: Exercise[]) => void;
}

/** Multi-select exercise picker; selection order is preserved. */
export function ExercisePickerDialog({ open, onOpenChange, onAdd }: Props) {
  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup>();
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [creating, setCreating] = useState(false);
  const q = useDebouncedValue(search.trim());
  const { data, isPending } = useExercises({ q: q || undefined, muscle });

  const close = (o: boolean) => {
    if (!o) {
      setSelected([]);
      setSearch('');
    }
    onOpenChange(o);
  };
  const toggle = (e: Exercise) =>
    setSelected((s) =>
      s.some((x) => x.exerciseId === e.exerciseId)
        ? s.filter((x) => x.exerciseId !== e.exerciseId)
        : [...s, e],
    );

  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add exercises</DialogTitle>
          </DialogHeader>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              placeholder="Search exercises"
              aria-label="Search exercises"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <MuscleFilter value={muscle} onChange={setMuscle} />
          <div className="max-h-[45dvh] min-h-48 overflow-y-auto rounded-lg border">
            {isPending ? (
              <div className="grid gap-2 p-2">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : data?.length ? (
              <ul className="divide-y">
                {data.map((e) => {
                  const idx = selected.findIndex((x) => x.exerciseId === e.exerciseId);
                  return (
                    <li key={e.exerciseId}>
                      <button
                        type="button"
                        aria-pressed={idx >= 0}
                        onClick={() => toggle(e)}
                        className={cn(
                          'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60',
                          idx >= 0 && 'bg-accent/60',
                        )}
                      >
                        <ExerciseSummary exercise={e} />
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                            idx >= 0 && 'border-primary bg-primary text-primary-foreground',
                          )}
                          aria-hidden
                        >
                          {idx >= 0 ? idx + 1 : ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No exercises found.
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() => setCreating(true)}
          >
            <Plus /> Create a custom exercise
          </Button>
          <DialogFooter>
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selected.length}
              onClick={() => {
                onAdd(selected);
                close(false);
              }}
            >
              <Check /> Add {selected.length || ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ExerciseFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(e) => setSelected((s) => [...s, e])}
      />
    </>
  );
}
