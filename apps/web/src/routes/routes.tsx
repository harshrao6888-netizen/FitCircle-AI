import type { RouteObject } from 'react-router';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage';
import { ChatPage } from '@/features/coach/ChatPage';
import { CoachPage } from '@/features/coach/CoachPage';
import { ExerciseDetailPage } from '@/features/exercises/ExerciseDetailPage';
import { ExerciseLibraryPage } from '@/features/exercises/ExerciseLibraryPage';
import { RoutineEditorPage } from '@/features/routines/RoutineEditorPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { RecordsPage } from '@/features/records/RecordsPage';
import { ActiveWorkoutPage } from '@/features/workout/ActiveWorkoutPage';
import { EditWorkoutPage } from '@/features/workout/EditWorkoutPage';
import { WorkoutPage } from '@/features/workout/WorkoutPage';
import { WorkoutSummaryPage } from '@/features/workout/WorkoutSummaryPage';
import { AppShell } from '@/layouts/AppShell';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PublicOnly, RequireAuth, RequireNoProfile, RequireProfile } from './guards';
import { NotFoundPage } from './NotFoundPage';

export const routes: RouteObject[] = [
  {
    element: <PublicOnly />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'verify-email', element: <VerifyEmailPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireNoProfile />,
        children: [{ path: 'onboarding', element: <OnboardingPage /> }],
      },
      {
        element: <RequireProfile />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'workout', element: <WorkoutPage /> },
              { path: 'workout/active', element: <ActiveWorkoutPage /> },
              { path: 'workout/:id/summary', element: <WorkoutSummaryPage /> },
              { path: 'workout/:id/edit', element: <EditWorkoutPage /> },
              { path: 'routines/new', element: <RoutineEditorPage key="new" /> },
              { path: 'routines/:id/edit', element: <RoutineEditorPage /> },
              { path: 'exercises', element: <ExerciseLibraryPage /> },
              { path: 'exercises/:id', element: <ExerciseDetailPage /> },
              { path: 'progress', element: <ProgressPage /> },
              { path: 'records', element: <RecordsPage /> },
              { path: 'history', element: <HistoryPage /> },
              { path: 'history/:id', element: <WorkoutSummaryPage /> },
              { path: 'coach', element: <CoachPage /> },
              { path: 'coach/:id', element: <ChatPage /> },
              { path: 'profile', element: <ProfilePage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];
