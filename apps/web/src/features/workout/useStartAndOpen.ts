import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ApiError } from '@/services/apiClient';
import { useActiveWorkout, useStartWorkout } from './api';

/** Start a workout (from a routine, or empty) and open it; an existing one is opened instead. */
export function useStartAndOpen() {
  const navigate = useNavigate();
  const activeWorkout = useActiveWorkout();
  const start = useStartWorkout();
  const startAndOpen = (routineId?: string) =>
    start.mutate(routineId, {
      onSuccess: () => navigate('/workout/active'),
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'ACTIVE_WORKOUT_EXISTS') {
          toast.info('You already have a workout in progress.');
          void activeWorkout.refetch();
          navigate('/workout/active');
        } else toast.error(e.message);
      },
    });
  return { startAndOpen, starting: start.isPending, activeWorkout };
}
