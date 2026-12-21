import { displayWeight, weightUnit } from '@fitcircle/shared';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/PageHeader';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AccountCard } from './AccountCard';
import { AiConsentCard } from './AiConsentCard';
import { useProfile } from './api';
import { GoalCard } from './GoalCard';
import { ProfileDetailsCard } from './ProfileDetailsCard';

export function ProfilePage() {
  // RequireProfile guarantees the profile is loaded before this page renders.
  const { data: profile } = useProfile();
  if (!profile) return null;
  const unit = weightUnit(profile.unitSystem);

  return (
    <>
      <PageHeader title="Profile & settings" subtitle={profile.name} />
      <div className="grid gap-4">
        <GoalCard profile={profile} />
        <Card>
          <CardHeader>
            <CardTitle>Body weight</CardTitle>
            <CardDescription>Log new weigh-ins from the Progress page.</CardDescription>
          </CardHeader>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs text-muted-foreground">Starting weight</dt>
              <dd className="font-semibold tabular">
                {displayWeight(profile.startingWeightKg, profile.unitSystem)} {unit}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Current weight</dt>
              <dd className="font-semibold tabular">
                {displayWeight(profile.currentWeightKg, profile.unitSystem)} {unit}
              </dd>
            </div>
          </dl>
        </Card>
        <ProfileDetailsCard profile={profile} />
        <AiConsentCard profile={profile} />
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Choose light, dark, or follow your device setting.</CardDescription>
          </CardHeader>
          <ThemeToggle />
        </Card>
        <AccountCard />
      </div>
    </>
  );
}
