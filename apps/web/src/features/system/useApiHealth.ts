import type { HealthStatus } from '@fitcircle/shared';
import { useQuery } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export function useApiHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async () => (await getApi().get<HealthStatus>('/health')).data,
    retry: 1,
    refetchInterval: 60_000,
  });
}
