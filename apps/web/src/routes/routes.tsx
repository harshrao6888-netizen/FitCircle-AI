import type { RouteObject } from 'react-router';
import { CoachPage } from '@/features/coach/CoachPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { WorkoutPage } from '@/features/workout/WorkoutPage';
import { AppShell } from '@/layouts/AppShell';
import { NotFoundPage } from './NotFoundPage';

// Auth pages and route guards are added in Phase 2.
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'workout', element: <WorkoutPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'coach', element: <CoachPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
