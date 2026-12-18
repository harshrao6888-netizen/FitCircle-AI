import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import type { TrendChartProps } from './TrendChart';

// Recharts is loaded only on pages that draw charts.
const TrendChart = lazy(() => import('./TrendChart'));

export function LazyTrendChart(props: TrendChartProps) {
  return (
    <Suspense fallback={<Skeleton style={{ height: props.height ?? 220 }} className="w-full" />}>
      <TrendChart {...props} />
    </Suspense>
  );
}
