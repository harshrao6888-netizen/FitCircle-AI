import { displayWeight, type NewRecord, type RecordType, type UnitSystem } from '@fitcircle/shared';
import { formatClock } from '@/features/workout/session';

/** Human-readable record value, in the user's units. */
export function formatRecord(
  type: RecordType,
  value: NewRecord['value'],
  units: UnitSystem,
): string {
  const unit = units === 'metric' ? 'kg' : 'lb';
  switch (type) {
    case 'heaviestSet':
      return `${displayWeight(value.weightKg ?? 0, units)} ${unit} × ${value.reps ?? 0}`;
    case 'bestSessionVolume':
      return `${displayWeight(value.volumeKg ?? 0, units, 0).toLocaleString()} ${unit}`;
    case 'maxRepsInSet':
    case 'maxSessionReps':
      return `${value.reps ?? 0} reps`;
    case 'longestSet':
    case 'longestSessionDuration':
      return formatClock(value.durationSec ?? 0);
  }
}

export const shortDate = (isoOrDate: string) =>
  new Date(isoOrDate.length === 10 ? `${isoOrDate}T12:00:00` : isoOrDate).toLocaleDateString(
    undefined,
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    },
  );
