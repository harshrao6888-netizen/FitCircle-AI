export function QuotaNote({ remaining, limit }: { remaining: number; limit: number }) {
  return (
    <p className="text-xs text-muted-foreground" aria-live="polite">
      {remaining === 0
        ? 'Daily limit reached. More messages tomorrow.'
        : `${remaining} of ${limit} messages left today`}
    </p>
  );
}
