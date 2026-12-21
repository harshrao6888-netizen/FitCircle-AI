import type { Dashboard } from '@fitcircle/shared';
import { useQuery } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const dashboardKeys = { all: ['dashboard'] as const };

export function useDashboard() {
  return useQuery({
    queryKey: dashboardKeys.all,
    // Summarises other pages' changes (workouts, weigh-ins), so refetch whenever it opens.
    staleTime: 0,
    queryFn: async () => (await getApi().get<Dashboard>('/dashboard')).data,
  });
}
