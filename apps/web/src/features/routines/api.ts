import type { Routine, RoutineCreateInput, RoutineUpdateInput } from '@fitcircle/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const routineKeys = {
  all: ['routines'] as const,
  list: (status: Routine['status']) => ['routines', 'list', status] as const,
  detail: (id: string) => ['routines', 'detail', id] as const,
};

export function useRoutines(status: Routine['status'] = 'active') {
  return useQuery({
    queryKey: routineKeys.list(status),
    queryFn: async () => (await getApi().get<Routine[]>(`/routines?status=${status}`)).data,
  });
}

export function useRoutine(id: string | undefined) {
  return useQuery({
    queryKey: routineKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await getApi().get<Routine>(`/routines/${id}`)).data,
  });
}

function useRoutineMutation<TVars>(fn: (vars: TVars) => Promise<Routine | void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: routineKeys.all }),
  });
}

export const useCreateRoutine = () =>
  useRoutineMutation(
    async (body: RoutineCreateInput) => (await getApi().post<Routine>('/routines', body)).data,
  );

export const useUpdateRoutine = (id: string) =>
  useRoutineMutation(
    async (body: RoutineUpdateInput) =>
      (await getApi().patch<Routine>(`/routines/${id}`, body)).data,
  );

export const useArchiveRoutine = () =>
  useRoutineMutation(async (id: string) => {
    await getApi().delete(`/routines/${id}`);
  });

export const useDuplicateRoutine = () =>
  useRoutineMutation(
    async (id: string) => (await getApi().post<Routine>(`/routines/${id}/duplicate`, {})).data,
  );
