/** Today's date (YYYY-MM-DD) in an IANA timezone, defaulting to the device's. */
export function localDateIn(timezone?: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
