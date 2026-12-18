import type { MuscleGroup } from '@fitcircle/shared';
import { Dumbbell, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useExercises } from './api';
import { ExerciseFormDialog } from './ExerciseFormDialog';
import { ExerciseRowContent } from './ExerciseRow';
import { MuscleFilter } from './MuscleFilter';

export function ExerciseLibraryPage() {
  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup>();
  const [creating, setCreating] = useState(false);
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError, refetch } = useExercises({ q: q || undefined, muscle });

  return (
    <>
      <PageHeader
        title="Exercise library"
        subtitle="Browse exercises or add your own."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> <span className="hidden sm:inline">New exercise</span>
            <span className="sm:hidden">New</span>
          </Button>
        }
      />
      <div className="grid gap-3">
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
        {isPending ? (
          <div className="grid gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            icon={Dumbbell}
            title="Couldn't load exercises"
            action={<Button onClick={() => void refetch()}>Retry</Button>}
          />
        ) : data.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No exercises found"
            description="Try a different search, or create a custom exercise."
            action={<Button onClick={() => setCreating(true)}>Create exercise</Button>}
          />
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {data.map((e) => (
              <li key={e.exerciseId}>
                <Link
                  to={`/exercises/${e.exerciseId}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted/50"
                >
                  <ExerciseRowContent exercise={e} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data && data.length > 0 && (
          <p className="text-center text-xs text-muted-foreground">{data.length} exercises</p>
        )}
      </div>
      <ExerciseFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
