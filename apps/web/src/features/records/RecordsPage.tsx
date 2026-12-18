import { RECORD_TYPE_LABELS, RECORD_TYPES } from '@fitcircle/shared';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { useRecords } from './api';
import { formatRecord, shortDate } from './format';

export function RecordsPage() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const units = profile?.unitSystem ?? 'metric';
  const { data, isPending, isError } = useRecords();

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 mb-3"
        onClick={() => navigate('/progress')}
      >
        <ArrowLeft /> Progress
      </Button>
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Personal records</h1>
      <p className="mb-6 text-sm text-muted-foreground">Calculated from your completed workouts.</p>

      {isPending ? (
        <Skeleton className="h-64" />
      ) : isError ? (
        <Alert variant="error">Could not load your records. Please try again later.</Alert>
      ) : data.records.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No records yet"
          description="Finish a workout and your best lifts, reps and times will appear here."
          action={
            <Button asChild>
              <Link to="/workout">Go to workouts</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
          <section aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="mb-3 font-semibold">
              Recent
            </h2>
            <ul className="divide-y rounded-xl border bg-card">
              {data.recent.map((r) => (
                <li key={`${r.exerciseId}-${r.type}`}>
                  <Link
                    to={`/history/${r.sessionId}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60"
                  >
                    <Trophy className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.exerciseName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {RECORD_TYPE_LABELS[r.type]} · {shortDate(r.achievedAt)}
                      </span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatRecord(r.type, r.value, units)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="all-heading">
            <h2 id="all-heading" className="mb-3 font-semibold">
              By exercise
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {data.records.map((rec) => (
                <li key={rec.exerciseId}>
                  <Card className="gap-2 p-4">
                    <Link
                      to={`/exercises/${rec.exerciseId}`}
                      className="font-medium hover:underline"
                    >
                      {rec.exerciseName}
                    </Link>
                    <dl className="grid gap-1 text-sm">
                      {RECORD_TYPES.filter((t) => rec[t]).map((t) => {
                        const { sessionId: _s, achievedAt, ...value } = rec[t]!;
                        return (
                          <div key={t} className="flex items-baseline justify-between gap-3">
                            <dt className="text-muted-foreground">{RECORD_TYPE_LABELS[t]}</dt>
                            <dd className="text-right tabular-nums">
                              <span className="font-semibold">{formatRecord(t, value, units)}</span>{' '}
                              <span className="text-xs text-muted-foreground">
                                {shortDate(achievedAt)}
                              </span>
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
