import type {
  Exercise,
  ExerciseCreateInput,
  ExerciseListQuery,
  ExerciseUpdateInput,
} from '@fitcircle/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const exerciseKeys = {
  all: ['exercises'] as const,
  list: (q: Partial<ExerciseListQuery>) => ['exercises', 'list', q] as const,
  detail: (id: string) => ['exercises', 'detail', id] as const,
};

function qs(q: Partial<ExerciseListQuery>) {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  if (q.muscle) p.set('muscle', q.muscle);
  if (q.owner && q.owner !== 'all') p.set('owner', q.owner);
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function useExercises(query: Partial<ExerciseListQuery> = {}) {
  return useQuery({
    queryKey: exerciseKeys.list(query),
    queryFn: async () => (await getApi().get<Exercise[]>(`/exercises${qs(query)}`)).data,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
}

export function useExercise(id: string | undefined) {
  return useQuery({
    queryKey: exerciseKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await getApi().get<Exercise>(`/exercises/${id}`)).data,
  });
}

export function useCreateExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: ExerciseCreateInput) =>
      (await getApi().post<Exercise>('/exercises', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: exerciseKeys.all }),
  });
}

export function useUpdateExercise(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: ExerciseUpdateInput) =>
      (await getApi().patch<Exercise>(`/exercises/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: exerciseKeys.all }),
  });
}

export function useArchiveExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await getApi().delete(`/exercises/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: exerciseKeys.all }),
  });
}
