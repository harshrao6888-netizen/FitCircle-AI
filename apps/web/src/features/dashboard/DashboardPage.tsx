import {
  displayWeight,
  RECORD_TYPE_LABELS,
  weightUnit,
  type Dashboard,
  type UnitSystem,
} from '@fitcircle/shared';
import {
  Bot,
  ChevronRight,
  Dumbbell,
  History,
  Moon,
  Play,
  Plus,
  Timer,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Stat } from '@/components/Stat';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/features/profile/api';
import { formatRecord, shortDate } from '@/features/records/format';
import { ApiStatusCard } from '@/features/system/ApiStatusCard';
import { formatClock } from '@/features/workout/session';
import { useStartAndOpen } from '@/features/workout/useStartAndOpen';
import { useDashboard } from './api';
import { WeekChart } from './WeekChart';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const signed = (n: number, digits = 1) =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

function SectionHeader({ title, to, label }: { title: string; to: string; label: string }) {
  return (
    <CardHeader className="flex-row items-center justify-between">
      <CardTitle>{title}</CardTitle>
      <Link to={to} className="text-sm font-medium text-primary hover:underline">
        {label}
      </Link>
    </CardHeader>
  );
}

function TodayCard({ d }: { d: Dashboard }) {
  const { startAndOpen, starting } = useStartAndOpen();
  if (d.activeSession)
    return (
      <Link
        to="/workout/active"
        className="flex items-center gap-3 rounded-xl border border-primary bg-primary/10 p-4 transition-colors hover:bg-primary/15"
      >
        <Timer className="size-6 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Workout in progress</span>
          <span className="block truncate text-sm text-muted-foreground">
            {d.activeSession.routineName ?? 'Empty workout'} · tap to resume
          </span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </Link>
    );
  return (
    <Card className="gap-3">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Today</p>
      {d.todayRoutine ? (
        <>
          <div>
            <p className="text-lg font-semibold">{d.todayRoutine.name}</p>
            <p className="text-sm text-muted-foreground">
              {d.todayRoutine.exerciseCount} exercise
              {d.todayRoutine.exerciseCount === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={starting} onClick={() => startAndOpen(d.todayRoutine!.routineId)}>
              <Play /> Start workout
            </Button>
            <Button variant="ghost" disabled={starting} onClick={() => startAndOpen()}>
              <Plus /> Empty workout
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Moon className="size-5 text-muted-foreground" aria-hidden /> Rest day
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={starting} onClick={() => startAndOpen()}>
              <Plus /> Start an empty workout
            </Button>
            <Button asChild variant="ghost">
              <Link to="/workout">Plan your week</Link>
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function Stats({ d, units }: { d: Dashboard; units: UnitSystem }) {
  const unit = weightUnit(units);
  const w = d.weight;
  const c = d.consistency;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Stat
        label="This week"
        value={`${d.week.completed} / ${d.week.target}`}
        hint={
          d.week.completed >= d.week.target
            ? 'Weekly target reached'
            : `${d.week.target - d.week.completed} to go`
        }
      />
      <Stat
        label="Consistency"
        value={c.pct === null ? '—' : `${c.pct}%`}
        hint={
          c.pct === null
            ? 'Shown after your first week'
            : `${c.completed} of ${c.target} in the last 4 weeks`
        }
      />
      <div className="col-span-2 sm:col-span-1">
        <Stat
          label="Weight"
          value={`${displayWeight(w.currentWeightKg, units)} ${unit}`}
          hint={[
            w.changeKg === 0
              ? 'No change yet'
              : `${signed(displayWeight(w.changeKg, units))} ${unit} since start`,
            w.toTargetKg !== undefined && w.toTargetKg !== 0
              ? `${displayWeight(Math.abs(w.toTargetKg), units)} ${unit} to target`
              : undefined,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </div>
    </div>
  );
}

function RecentPrs({ d, units }: { d: Dashboard; units: UnitSystem }) {
  return (
    <Card className="gap-3">
      <SectionHeader title="Recent PRs" to="/records" label="All records" />
      {d.recentPrs.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Personal records appear here after your workouts.
        </p>
      ) : (
        <ul className="divide-y">
          {d.recentPrs.map((r) => (
            <li
              key={`${r.exerciseId}-${r.type}-${r.sessionId}`}
              className="flex items-center gap-3 py-2"
            >
              <Trophy className="size-4 shrink-0 text-primary" aria-hidden />
              <Link to={`/exercises/${r.exerciseId}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate text-sm font-medium">{r.exerciseName}</span>
                <span className="block text-xs text-muted-foreground">
                  {RECORD_TYPE_LABELS[r.type]} · {shortDate(r.achievedAt)}
                </span>
              </Link>
              <span className="text-sm font-semibold tabular-nums">
                {formatRecord(r.type, r.value, units)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentWorkouts({ d }: { d: Dashboard }) {
  return (
    <Card className="gap-3">
      <SectionHeader title="Recent workouts" to="/history" label="History" />
      {d.recentWorkouts.length === 0 ? (
        <p className="text-sm text-muted-foreground">Your completed workouts appear here.</p>
      ) : (
        <ul className="divide-y">
          {d.recentWorkouts.map((w) => (
            <li key={w.sessionId}>
              <Link
                to={`/history/${w.sessionId}`}
                className="flex items-center gap-3 py-2 hover:underline"
              >
                <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {w.routine?.name ?? 'Workout'}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {shortDate(w.localDate)}
                    {w.durationSec ? ` · ${formatClock(w.durationSec)}` : ''}
                  </span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading your dashboard">
      <Skeleton className="h-32 rounded-xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="col-span-2 h-20 rounded-xl sm:col-span-1" />
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}

export function DashboardPage() {
  const { data: profile } = useProfile();
  const dashboard = useDashboard();
  const timeZone = profile?.timezone;
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now),
  );
  const d = dashboard.data;
  const firstName = d?.greetingName || profile?.name.split(' ')[0];
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(now);
  const units = profile?.unitSystem ?? 'metric';
  const isNew = d && d.recentWorkouts.length === 0 && !d.activeSession;

  return (
    <>
      <PageHeader
        title={`${greeting(hour)}${firstName ? `, ${firstName}` : ''}`}
        subtitle={dateLabel}
      />
      {dashboard.isPending ? (
        <DashboardSkeleton />
      ) : dashboard.isError || !d ? (
        <Alert variant="error">
          Could not load your dashboard.{' '}
          <button type="button" className="underline" onClick={() => void dashboard.refetch()}>
            Try again
          </button>
        </Alert>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="grid content-start gap-4">
            <TodayCard d={d} />
            {isNew && (
              <EmptyState
                icon={Dumbbell}
                title="Log your first workout"
                description="Your weekly stats, records and recent activity fill in as you train."
              />
            )}
            <Stats d={d} units={units} />
            <Card className="gap-3">
              <CardHeader>
                <CardTitle>This week</CardTitle>
              </CardHeader>
              <WeekChart days={d.week.days} today={d.today} />
            </Card>
          </div>
          <div className="grid content-start gap-4">
            <Link
              to="/coach"
              className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50"
            >
              <Bot className="size-6 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Ask your AI coach</span>
                <span className="block text-sm text-muted-foreground">
                  Progress, routines and nutrition basics, from your own logs
                </span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
            <RecentPrs d={d} units={units} />
            <RecentWorkouts d={d} />
            {import.meta.env.DEV && <ApiStatusCard />}
          </div>
        </div>
      )}
    </>
  );
}
