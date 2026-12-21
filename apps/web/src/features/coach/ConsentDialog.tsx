import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSaveProfile } from '@/features/profile/api';

export function ConsentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveProfile();
  const decide = (granted: boolean) =>
    save.mutate({ aiConsent: { granted } }, { onSuccess: () => onOpenChange(false) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Personalised coaching</DialogTitle>
          <DialogDescription>
            The coach can answer from your own training data. Choose what it may use.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p>
            <span className="font-medium">What is shared:</span> your goal, experience, weekly
            target, diet preference, height, an age band, body-weight trend, routines, recent
            workouts and personal records, summarised by the app. Never your email, name or exact
            birth date.
          </p>
          <p>
            <span className="font-medium">With whom:</span> OpenAI, which generates the replies
            under its API data-usage terms. The app asks it not to store the conversation.
          </p>
          <p>
            <span className="font-medium">General mode:</span> only your question and the chat are
            sent, with no personal data. You can change this at any time from the coach page.
          </p>
          {save.isError && <Alert variant="error">Could not save your choice. Try again.</Alert>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={() => decide(false)}>
            Use general mode
          </Button>
          <Button disabled={save.isPending} onClick={() => decide(true)}>
            Allow personalised coaching
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
