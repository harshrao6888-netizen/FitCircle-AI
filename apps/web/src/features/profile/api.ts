import type {
  FitnessGoalRecord,
  GoalCreateInput,
  GoalUpdateInput,
  OnboardingInput,
  Profile,
  ProfileUpdateInput,
} from '@fitcircle/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/services/apiClient';
import { getApi } from '@/services/api';

export const profileKeys = {
  profile: ['profile'] as const,
  goals: ['goals'] as const,
};

/** Profile or null when the user has not onboarded yet (API 404). */
export function useProfile(enabled = true) {
  return useQuery({
    queryKey: profileKeys.profile,
    enabled,
    queryFn: async (): Promise<Profile | null> => {
      try {
        return (await getApi().get<Profile>('/profile')).data;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: OnboardingInput | ProfileUpdateInput) =>
      (await getApi().patch<Profile>('/profile', body)).data,
    onSuccess: (profile) => {
      qc.setQueryData(profileKeys.profile, profile);
      void qc.invalidateQueries({ queryKey: profileKeys.goals });
    },
  });
}

export function useGoals() {
  return useQuery({
    queryKey: profileKeys.goals,
    queryFn: async () => (await getApi().get<FitnessGoalRecord[]>('/goals')).data,
  });
}

export function useChangeGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: GoalCreateInput) =>
      (await getApi().post<FitnessGoalRecord>('/goals', body)).data,
    onSuccess: () =>
      qc
        .invalidateQueries({ queryKey: ['profile'] })
        .then(() => qc.invalidateQueries({ queryKey: profileKeys.goals })),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ goalId, ...body }: GoalUpdateInput & { goalId: string }) =>
      (await getApi().patch<FitnessGoalRecord>(`/goals/${goalId}`, body)).data,
    onSuccess: () =>
      qc
        .invalidateQueries({ queryKey: ['profile'] })
        .then(() => qc.invalidateQueries({ queryKey: profileKeys.goals })),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async () => {
      await getApi().request<void>('DELETE', '/account', { confirm: 'DELETE' });
    },
  });
}
