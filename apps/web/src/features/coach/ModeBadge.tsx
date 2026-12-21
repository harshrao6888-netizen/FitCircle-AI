import { ShieldCheck, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { useProfile } from '@/features/profile/api';
import { isPersonalized, needsConsentDecision } from './consent';
import { ConsentDialog } from './ConsentDialog';

/** Shows personalised vs general mode; opens the consent sheet (automatically on first visit). */
export function ModeBadge() {
  const { data: profile } = useProfile();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const mustDecide = !!profile && needsConsentDecision(profile);
  const personalized = isPersonalized(profile);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Coach mode: ${personalized ? 'personalised' : 'general'}. Change data sharing`}
        className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Badge variant={personalized ? 'default' : 'outline'}>
          {personalized ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
          {personalized ? 'Personalised' : 'General mode'}
        </Badge>
      </button>
      <ConsentDialog
        open={open || (mustDecide && !dismissed)}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setDismissed(true);
        }}
      />
    </>
  );
}
