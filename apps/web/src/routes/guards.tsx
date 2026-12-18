import { RefreshCw, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { FullScreenLoader } from '@/components/Spinner';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/useAuth';
import { useProfile } from '@/features/profile/api';

/** Signed-in users only; others go to /login and come back afterwards. */
export function RequireAuth() {
  const { data: user, isPending } = useSession();
  const location = useLocation();
  if (isPending) return <FullScreenLoader />;
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Auth pages are for signed-out users only. */
export function PublicOnly() {
  const { data: user, isPending } = useSession();
  if (isPending) return <FullScreenLoader />;
  if (user) return <Navigate to="/" replace />;
  return <Outlet />;
}

function ProfileError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md items-center px-4">
      <EmptyState
        icon={TriangleAlert}
        title="Couldn't load your profile"
        description="Check your connection and try again."
        action={
          <Button onClick={onRetry}>
            <RefreshCw /> Retry
          </Button>
        }
        className="w-full"
      />
    </div>
  );
}

/** Users who haven't finished onboarding are redirected to it. */
export function RequireProfile({ children }: { children?: ReactNode }) {
  const { data: profile, isPending, isError, refetch } = useProfile();
  if (isPending) return <FullScreenLoader />;
  if (isError) return <ProfileError onRetry={() => void refetch()} />;
  if (!profile) return <Navigate to="/onboarding" replace />;
  return children ?? <Outlet />;
}

/** Onboarding is only for users without a profile. */
export function RequireNoProfile() {
  const { data: profile, isPending, isError, refetch } = useProfile();
  if (isPending) return <FullScreenLoader />;
  if (isError) return <ProfileError onRetry={() => void refetch()} />;
  if (profile) return <Navigate to="/" replace />;
  return <Outlet />;
}
