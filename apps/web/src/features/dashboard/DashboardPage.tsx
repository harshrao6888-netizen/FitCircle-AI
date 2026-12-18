import { House } from 'lucide-react';
import { ComingSoon } from '@/components/ComingSoon';
import { PageHeader } from '@/components/PageHeader';
import { ApiStatusCard } from '@/features/system/ApiStatusCard';

export function DashboardPage() {
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  return (
    <>
      <PageHeader title="Welcome to FitCircle AI" subtitle={today} />
      <div className="grid gap-4">
        <ApiStatusCard />
        <ComingSoon icon={House} feature="Your dashboard" phase={7} />
      </div>
    </>
  );
}
