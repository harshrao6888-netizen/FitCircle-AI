import { Dumbbell } from 'lucide-react';
import { ComingSoon } from '@/components/ComingSoon';
import { PageHeader } from '@/components/PageHeader';

export function WorkoutPage() {
  return (
    <>
      <PageHeader title="Workout" subtitle="Routines, exercise library and workout logging" />
      <ComingSoon icon={Dumbbell} feature="Workout tracking" phase={4} />
    </>
  );
}
