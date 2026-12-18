import { Cloud, CloudOff, Loader2, TriangleAlert } from 'lucide-react';
import type { SyncStatus } from '../syncEngine';

const VIEW: Record<SyncStatus, { label: string; icon: typeof Cloud; className?: string }> = {
  saved: { label: 'Saved', icon: Cloud },
  pending: { label: 'Saving…', icon: Loader2 },
  saving: { label: 'Saving…', icon: Loader2 },
  offline: {
    label: 'Offline · saved on this device',
    icon: CloudOff,
    className: 'text-amber-600 dark:text-amber-400',
  },
  conflict: { label: 'Changed elsewhere', icon: TriangleAlert, className: 'text-destructive' },
  error: { label: 'Not saved', icon: TriangleAlert, className: 'text-destructive' },
  ended: { label: 'Ended elsewhere', icon: TriangleAlert, className: 'text-destructive' },
};

export function SyncBadge({ status }: { status: SyncStatus }) {
  const v = VIEW[status];
  const Icon = v.icon;
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 text-xs text-muted-foreground ${v.className ?? ''}`}
    >
      <Icon
        className={`size-3.5 ${status === 'saving' || status === 'pending' ? 'animate-spin' : ''}`}
        aria-hidden
      />
      {v.label}
    </span>
  );
}
