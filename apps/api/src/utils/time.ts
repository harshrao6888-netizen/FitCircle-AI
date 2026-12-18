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

/** Offset of `tz` from UTC at an instant, in ms (positive east of UTC). */
function tzOffsetMs(instant: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** UTC instant (ISO) of local midnight starting `date` in `timezone`, DST-aware. */
export function zonedDayStartUtc(date: string, timezone: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - tzOffsetMs(guess, timezone);
  t = guess - tzOffsetMs(t, timezone);
  return new Date(t).toISOString();
}

/** Inclusive UTC bounds for local dates `from`..`to` (either may be open). */
export function utcBounds(
  timezone: string,
  from?: string,
  to?: string,
): { start: string; end: string } {
  const start = from ? zonedDayStartUtc(from, timezone) : '0000';
  let end = '9999';
  if (to) {
    const [y, m, d] = to.split('-').map(Number) as [number, number, number];
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    end = new Date(Date.parse(zonedDayStartUtc(next, timezone)) - 1).toISOString();
  }
  return { start, end };
}
