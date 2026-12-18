import type { WorkoutListItem } from '@fitcircle/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export function useWorkoutHistory(filter: { from?: string; to?: string }) {
  return useInfiniteQuery({
    queryKey: ['workouts', 'history', filter],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '20' });
      if (filter.from) qs.set('from', filter.from);
      if (filter.to) qs.set('to', filter.to);
      if (pageParam) qs.set('cursor', pageParam);
      const res = await getApi().get<WorkoutListItem[]>(`/workouts?${qs}`);
      return { items: res.data, nextCursor: res.meta?.nextCursor as string | undefined };
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}
