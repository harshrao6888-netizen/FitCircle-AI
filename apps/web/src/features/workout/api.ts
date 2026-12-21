import type { ActiveWorkout, WorkoutSession, WorkoutUpdateInput } from '@fitcircle/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const workoutKeys = {
  all: ['workouts'] as const,
  active: ['workouts', 'active'] as const,
  detail: (id: string) => ['workouts', 'detail', id] as const,
};

export function useActiveWorkout() {
  return useQuery({
    queryKey: workoutKeys.active,
    queryFn: async () => (await getApi().get<ActiveWorkout | null>('/workouts/active')).data,
  });
}

export function useWorkout(id: string | undefined) {
  return useQuery({
    queryKey: workoutKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await getApi().get<WorkoutSession>(`/workouts/${id}`)).data,
  });
}

export const saveWorkout = async (id: string, body: WorkoutUpdateInput) =>
  (await getApi().patch<WorkoutSession>(`/workouts/${id}`, body)).data;

export function useStartWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (routineId?: string) =>
      (await getApi().post<ActiveWorkout>('/workouts', routineId ? { routineId } : {})).data,
    onSuccess: (data) => qc.setQueryData(workoutKeys.active, data),
  });
}

export function useCompleteWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      expectedVersion,
      times,
    }: {
      id: string;
      expectedVersion: number;
      /** Explicit start/finish for a workout logged after training (today only). */
      times?: { startedAt: string; completedAt: string };
    }) =>
      (
        await getApi().post<WorkoutSession>(`/workouts/${id}/complete`, {
          expectedVersion,
          ...times,
        })
      ).data,
    onSuccess: (session) => {
      qc.setQueryData(workoutKeys.active, null);
      qc.setQueryData(workoutKeys.detail(session.sessionId), session);
      void qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

export function useDiscardWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await getApi().post(`/workouts/${id}/discard`);
    },
    onSuccess: () => {
      qc.setQueryData(workoutKeys.active, null);
      void qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

export function useDeleteWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await getApi().delete(`/workouts/${id}`);
    },
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: workoutKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

export function useSaveCompletedWorkout(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: WorkoutUpdateInput) => saveWorkout(id, body),
    onSuccess: (session) => {
      qc.setQueryData(workoutKeys.detail(id), session);
      void qc.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}
