import type { LucideIcon } from 'lucide-react';
import { EmptyState } from './EmptyState';

/** Placeholder for modules not built yet. Never shows fabricated data. */
export function ComingSoon({
  icon,
  feature,
  phase,
}: {
  icon: LucideIcon;
  feature: string;
  phase: number;
}) {
  return (
    <EmptyState
      icon={icon}
      title={`${feature} is on the way`}
      description={`This part of FitCircle AI is planned for Phase ${phase} of development.`}
    />
  );
}
