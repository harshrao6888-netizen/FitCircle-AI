import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { hhmm, timesFromInputs, type LoggedTimes } from '../loggedTimes';

function formatDuration(t: LoggedTimes): string {
  const mins = Math.round((Date.parse(t.completedAt) - Date.parse(t.startedAt)) / 60_000);
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

interface LogCompletedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (times: LoggedTimes) => void;
  pending?: boolean;
  /**
   * Sets that will be saved as done (filled sets, see `markFilledSetsDone`). Routine workouts
   * start with every planned set filled in, so the user must see this to remove sets not done.
   */
  setsToSave: number;
  /** For tests; defaults to the time the dialog opens. */
  now?: Date;
}

/** "Already done?": the start and finish times of a workout logged after training. */
export function LogCompletedDialog({ open, onOpenChange, ...rest }: LogCompletedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log completed workout</DialogTitle>
          <DialogDescription>When did you train today?</DialogDescription>
        </DialogHeader>
        {/* Rendered only while open, so the times reset every time it opens. */}
        <TimesForm onCancel={() => onOpenChange(false)} {...rest} />
      </DialogContent>
    </Dialog>
  );
}

function TimesForm({
  onSave,
  onCancel,
  pending,
  setsToSave,
  now: fixedNow,
}: Omit<LogCompletedDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const [openedAt] = useState(() => fixedNow ?? new Date());
  const [end, setEnd] = useState(() => hhmm(openedAt));
  const [start, setStart] = useState(() => {
    const midnight = new Date(openedAt);
    midnight.setHours(0, 0, 0, 0);
    const hourAgo = new Date(openedAt.getTime() - 60 * 60_000);
    return hhmm(hourAgo < midnight ? midnight : hourAgo);
  });
  // Check against the real clock when not fixed, so a dialog left open stays honest.
  const result = timesFromInputs(start, end, fixedNow ?? new Date());
  const error = 'error' in result ? result.error : undefined;

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!error && setsToSave) onSave(result as LoggedTimes);
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="log-started-at">Started at</Label>
          <Input
            id="log-started-at"
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-invalid={!!error}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="log-finished-at">Finished at</Label>
          <Input
            id="log-finished-at"
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            aria-invalid={!!error}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Duration: {formatDuration(result as LoggedTimes)}
        </p>
      )}
      <p className={setsToSave ? 'text-sm' : 'text-sm text-destructive'}>
        {setsToSave
          ? `${setsToSave} ${setsToSave === 1 ? 'set' : 'sets'} will be saved as done. Remove any you didn't do first.`
          : 'Enter reps or a time for at least one set first.'}
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={!!error || !setsToSave || pending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
