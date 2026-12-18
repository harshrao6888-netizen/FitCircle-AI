import type {
  ProgressCreateInput,
  ProgressEntry,
  ProgressList,
  ProgressRange,
  ProgressUpdateInput,
} from '@fitcircle/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileKeys } from '@/features/profile/api';
import { getApi } from '@/services/api';

export const progressKeys = {
  all: ['progress'] as const,
  list: (range: ProgressRange) => ['progress', 'list', range] as const,
};

export function useProgress(range: ProgressRange) {
  return useQuery({
    queryKey: progressKeys.list(range),
    queryFn: async () => (await getApi().get<ProgressList>(`/progress?range=${range}`)).data,
    placeholderData: (prev) => prev,
  });
}

/** Progress writes can move the profile's current weight, so both are refreshed. */
function useProgressMutation<V>(fn: (vars: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: progressKeys.all });
      void qc.invalidateQueries({ queryKey: profileKeys.profile });
    },
  });
}

export const useLogProgress = () =>
  useProgressMutation(
    async (body: ProgressCreateInput) =>
      (await getApi().post<ProgressEntry>('/progress', body)).data,
  );

export const useUpdateProgress = () =>
  useProgressMutation(
    async ({ date, body }: { date: string; body: ProgressUpdateInput }) =>
      (await getApi().patch<ProgressEntry>(`/progress/${date}`, body)).data,
  );

export const useDeleteProgress = () =>
  useProgressMutation(async (date: string) => {
    await getApi().delete(`/progress/${date}`);
  });
