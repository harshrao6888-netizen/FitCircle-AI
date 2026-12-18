import type { ExerciseHistory, RecordsList } from '@fitcircle/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const recordKeys = {
  all: ['records'] as const,
  list: ['records', 'list'] as const,
  exerciseHistory: (id: string) => ['records', 'exercise-history', id] as const,
};

export function useRecords() {
  return useQuery({
    queryKey: recordKeys.list,
    queryFn: async () => (await getApi().get<RecordsList>('/records')).data,
  });
}

/** An exercise's past performances (newest first, 50 per page) plus its PR item. */
export function useExerciseHistory(exerciseId: string | undefined) {
  return useInfiniteQuery({
    queryKey: recordKeys.exerciseHistory(exerciseId ?? ''),
    enabled: !!exerciseId,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '50' });
      if (pageParam) qs.set('cursor', pageParam);
      const res = await getApi().get<ExerciseHistory>(`/exercises/${exerciseId}/history?${qs}`);
      return { ...res.data, nextCursor: res.meta?.nextCursor as string | undefined };
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}
