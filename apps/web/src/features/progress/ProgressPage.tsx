import { TrendingUp } from 'lucide-react';
import { ComingSoon } from '@/components/ComingSoon';
import { PageHeader } from '@/components/PageHeader';

export function ProgressPage() {
  return (
    <>
      <PageHeader title="Progress" subtitle="Body weight, measurements and personal records" />
      <ComingSoon icon={TrendingUp} feature="Progress tracking" phase={5} />
    </>
  );
}
