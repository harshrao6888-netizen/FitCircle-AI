import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Hub } from 'aws-amplify/utils';
import { useEffect } from 'react';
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
          qc.clear();
          qc.setQueryData(AUTH_QUERY_KEY, null);
        } else if (payload.event === 'signedIn' || payload.event === 'tokenRefresh_failure') {
          void qc.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
        }
      }),
    [qc],
  );
}
