import { CloudOff, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useSession } from '@/features/auth/useAuth';
import { useDraftStore } from '@/features/workout/draftStore';
import { useOnline } from '@/hooks/useOnline';

/**
 * App-wide notices: no connection, and workout changes kept on this device that the
 * server doesn't have yet (they sync when the workout is opened again).
 */
export function StatusBanners() {
  const online = useOnline();
  const { pathname } = useLocation();
  const { data: user } = useSession();
  const draft = useDraftStore((s) => s.draft);
  const unsynced =
    !!draft?.dirty && draft.userId === user?.userId && pathname !== '/workout/active';

  if (online && !unsynced) return null;
  return (
    <div className="mb-4 grid gap-2" role="status" aria-live="polite">
      {!online && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <CloudOff className="size-4 shrink-0" aria-hidden />
          You're offline. A workout in progress keeps saving on this device; other changes need a
          connection.
        </p>
      )}
      {unsynced && (
        <Link
          to="/workout/active"
          className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm hover:bg-primary/15"
        >
          <RefreshCw className="size-4 shrink-0" aria-hidden />
          <span>
            Some workout changes are only on this device.{' '}
            <span className="font-medium underline">Open the workout to sync them.</span>
          </span>
        </Link>
      )}
    </div>
  );
}
