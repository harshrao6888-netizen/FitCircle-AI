import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Hub } from 'aws-amplify/utils';
import { useEffect } from 'react';
import { useDraftStore } from '@/features/workout/draftStore';
import { getSessionUser } from '@/services/auth';

export const AUTH_QUERY_KEY = ['auth', 'session'] as const;

export function useSession() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: getSessionUser,
    staleTime: Infinity,
    retry: false,
  });
}

/** Keeps the session query in sync with Amplify sign-in/sign-out events. */
export function useAuthEvents() {
  const qc = useQueryClient();
  useEffect(
    () =>
      Hub.listen('auth', ({ payload }) => {
        if (payload.event === 'signedOut') {
          // Keep a draft with unsaved sets (it is tied to the user ID); drop a synced one.
          if (!useDraftStore.getState().draft?.dirty) useDraftStore.getState().clearDraft();
          qc.clear();
          qc.setQueryData(AUTH_QUERY_KEY, null);
        } else if (payload.event === 'signedIn' || payload.event === 'tokenRefresh_failure') {
          void qc.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
        }
      }),
    [qc],
  );
}
