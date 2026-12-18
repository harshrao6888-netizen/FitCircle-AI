import { WEEKDAY_LABELS, type Routine } from '@fitcircle/shared';
import { Archive, Copy, MoreVertical, Pencil, Play, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Props {
  routine: Routine;
  onDuplicate: () => void;
  onArchive?: () => void;
  onStart?: () => void;
  busy?: boolean;
}

export function RoutineCard({ routine, onDuplicate, onArchive, onStart, busy }: Props) {
  const [menu, setMenu] = useState(false);
  const archived = routine.status === 'archived';
  const muscles = [...new Set(routine.exercises.map((e) => e.primaryMuscle))].length;
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{routine.name}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {routine.exercises.length} {routine.exercises.length === 1 ? 'exercise' : 'exercises'}
            {muscles > 0 && ` · ${muscles} muscle ${muscles === 1 ? 'group' : 'groups'}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            {routine.scheduledDays.length ? (
              routine.scheduledDays.map((d) => (
                <Badge key={d} variant="secondary">
                  {WEEKDAY_LABELS[d].short}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {archived ? 'Archived' : 'Not scheduled'}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onStart && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Start ${routine.name}`}
              disabled={busy}
              onClick={onStart}
            >
              <Play />
            </Button>
          )}
          {!archived && (
            <Button variant="ghost" size="icon" asChild aria-label={`Edit ${routine.name}`}>
              <Link to={`/routines/${routine.routineId}/edit`}>
                <Pencil />
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={`More actions for ${routine.name}`}
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            <MoreVertical />
          </Button>
        </div>
      </div>
      {menu && (
        <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
          <Button variant="outline" size="sm" disabled={busy} onClick={onDuplicate}>
            {archived ? <RotateCcw /> : <Copy />} {archived ? 'Restore as copy' : 'Duplicate'}
          </Button>
          {onArchive && (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive"
              disabled={busy}
              onClick={onArchive}
            >
              <Archive /> Archive
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
