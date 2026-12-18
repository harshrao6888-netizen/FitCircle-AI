import { House } from 'lucide-react';
import { ComingSoon } from '@/components/ComingSoon';
import { PageHeader } from '@/components/PageHeader';
import { useProfile } from '@/features/profile/api';
import { ApiStatusCard } from '@/features/system/ApiStatusCard';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { data: profile } = useProfile();
  const timeZone = profile?.timezone;
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now),
  );
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(now);
  const firstName = profile?.name.split(' ')[0];

  return (
    <>
      <PageHeader
        title={`${greeting(hour)}${firstName ? `, ${firstName}` : ''}`}
        subtitle={today}
      />
      <div className="grid gap-4">
        {import.meta.env.DEV && <ApiStatusCard />}
        <ComingSoon icon={House} feature="Your dashboard" phase={7} />
      </div>
    </>
  );
}
