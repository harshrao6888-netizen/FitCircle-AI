import type { Profile } from '@fitcircle/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isPersonalized, needsConsentDecision } from '@/features/coach/consent';
import { ConsentDialog } from '@/features/coach/ConsentDialog';

/** Change the AI coach data-sharing choice (docs/AI_INTEGRATION.md §7). */
export function AiConsentCard({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const state = needsConsentDecision(profile)
    ? 'Not chosen yet: the coach answers in general mode until you decide.'
    : isPersonalized(profile)
      ? 'Personalised: the coach may use summaries of your profile and training data.'
      : 'General mode: the coach gets only your question and the chat, no personal data.';
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI coach data sharing</CardTitle>
        <CardDescription>{state}</CardDescription>
      </CardHeader>
      <div>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Change
        </Button>
      </div>
      <ConsentDialog open={open} onOpenChange={setOpen} />
    </Card>
  );
}
