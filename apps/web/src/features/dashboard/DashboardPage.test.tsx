import type { Dashboard } from '@fitcircle/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiClient';
import { DashboardPage } from './DashboardPage';

const get = vi.fn();
vi.mock('@/services/api', () => ({
  getApi: () => ({ get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() }),
}));
vi.mock('@/features/system/ApiStatusCard', () => ({ ApiStatusCard: () => null }));

const days = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-12-${21 + i}`,
  workouts: 0,
  minutes: 0,
}));

const empty: Dashboard = {
  greetingName: 'Asha',
  today: '2026-12-22',
  weekday: 2,
  restDay: true,
  week: { start: '2026-12-21', completed: 0, target: 4, days },
  consistency: { from: '2026-11-23', to: '2026-12-20', completed: 0, target: 16, pct: null },
  weight: {
    startingWeightKg: 62.5,
    startingWeightDate: '2026-12-20',
    currentWeightKg: 62.5,
    currentWeightDate: '2026-12-20',
    targetWeightKg: 60,
    toTargetKg: -2.5,
    changeKg: 0,
    changePct: 0,
  },
  recentPrs: [],
  recentWorkouts: [],
};

function renderPage(dashboard: Dashboard | Error, unitSystem = 'metric') {
  get.mockImplementation((path: string) => {
    if (path === '/profile')
      return Promise.resolve({ data: { name: 'Asha Rao', timezone: 'UTC', unitSystem } });
    return dashboard instanceof Error
      ? Promise.reject(dashboard)
      : Promise.resolve({ data: dashboard });
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('shows a new user empty states, never placeholder numbers', async () => {
    renderPage(empty);
    expect(await screen.findByText('Rest day')).toBeInTheDocument();
    expect(screen.getByText('Log your first workout')).toBeInTheDocument();
    expect(screen.getByText('0 / 4')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Shown after your first week')).toBeInTheDocument();
    expect(screen.getByText('No change yet · 2.5 kg to target')).toBeInTheDocument();
    expect(screen.getByText(/Personal records appear here/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ask your AI coach/ })).toHaveAttribute(
      'href',
      '/coach',
    );
  });

  it("shows today's routine, stats in the user's units, PRs, workouts and the week", async () => {
    const week = days.map((d, i) => (i === 1 ? { ...d, workouts: 2, minutes: 95 } : d));
    renderPage(
      {
        ...empty,
        restDay: false,
        todayRoutine: { routineId: 'r1', name: 'Push day', exerciseCount: 5 },
        week: { ...empty.week, completed: 2, days: week },
        consistency: { ...empty.consistency, completed: 12, pct: 75 },
        weight: { ...empty.weight, currentWeightKg: 61.5, changeKg: -1, toTargetKg: -1.5 },
        recentPrs: [
          {
            exerciseId: 'sys_barbell-bench-press',
            exerciseName: 'Bench Press',
            trackingType: 'weight_reps',
            type: 'heaviestSet',
            value: { weightKg: 60, reps: 8 },
            sessionId: 's1',
            achievedAt: '2026-12-22T10:00:00Z',
          },
        ],
        recentWorkouts: [
          {
            sessionId: 's1',
            routine: { routineId: 'r1', name: 'Push day' },
            startedAt: '2026-12-22T09:00:00Z',
            completedAt: '2026-12-22T10:00:00Z',
            localDate: '2026-12-22',
            durationSec: 3600,
            exerciseNames: ['Bench Press'],
          },
        ],
      },
      'imperial',
    );
    expect(await screen.findByText('5 exercises')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start workout/ })).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('12 of 16 in the last 4 weeks')).toBeInTheDocument();
    expect(screen.getByText('135.6 lb')).toBeInTheDocument();
    expect(screen.getByText('132.3 lb × 8')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Push day/ })).toHaveAttribute('href', '/history/s1');
    expect(screen.queryByText('Log your first workout')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { hidden: true });
    expect(
      within(table).getByRole('row', { name: 'Tuesday 2 95', hidden: true }),
    ).toBeInTheDocument();
  });

  it('offers to resume a workout in progress', async () => {
    renderPage({
      ...empty,
      activeSession: { sessionId: 's9', startedAt: '2026-12-22T09:00:00Z', routineName: 'Legs' },
    });
    expect(await screen.findByRole('link', { name: /Workout in progress/ })).toHaveAttribute(
      'href',
      '/workout/active',
    );
  });

  it('shows an error with retry when loading fails', async () => {
    renderPage(new ApiError(500, 'INTERNAL', 'boom'));
    expect(await screen.findByText(/Could not load your dashboard/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
