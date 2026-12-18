/** Current calendar year in the given IANA timezone. */
export function currentYearIn(timezone: string, now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric' }).format(now),
  );
}

/** Today's local date (YYYY-MM-DD) in the given IANA timezone. */
export function localDateIn(timezone: string, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
