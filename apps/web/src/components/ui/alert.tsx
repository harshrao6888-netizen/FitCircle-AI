import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/utils/cn';

const ICONS = { error: CircleAlert, success: CircleCheck, info: Info };
const STYLES = {
  error: 'border-destructive/40 bg-destructive/10 text-destructive',
  success: 'border-success/40 bg-success/10 text-success',
  info: 'border-border bg-muted text-foreground',
};

function Alert({
  variant = 'info',
  className,
  children,
  ...props
}: React.ComponentProps<'div'> & { variant?: keyof typeof ICONS }) {
  const Icon = ICONS[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
        STYLES[variant],
        className,
      )}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export { Alert };
