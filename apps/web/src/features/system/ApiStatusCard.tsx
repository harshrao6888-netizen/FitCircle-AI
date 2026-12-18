import { CircleCheck, CircleX } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useApiHealth } from './useApiHealth';

/** Development aid: confirms the web app can reach the API. */
export function ApiStatusCard() {
  const { data, isPending, isError, error } = useApiHealth();
  return (
    <Card>
      <CardHeader>
        <CardTitle>API connection</CardTitle>
        <CardDescription>Checks that the app can reach the FitCircle API.</CardDescription>
      </CardHeader>
      {isPending ? (
        <Skeleton className="h-6 w-48" />
      ) : isError ? (
        <p className="flex items-center gap-2 text-sm font-medium text-destructive" role="status">
          <CircleX className="size-5" aria-hidden /> Unreachable — {error.message}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm font-medium text-success" role="status">
          <CircleCheck className="size-5" aria-hidden /> Connected · API v{data.version}
        </p>
      )}
    </Card>
  );
}
