import { Bot } from 'lucide-react';
import { ComingSoon } from '@/components/ComingSoon';
import { PageHeader } from '@/components/PageHeader';

export function CoachPage() {
  return (
    <>
      <PageHeader title="AI Coach" subtitle="Personalized answers from your own training data" />
      <ComingSoon icon={Bot} feature="The AI coach" phase={6} />
    </>
  );
}
