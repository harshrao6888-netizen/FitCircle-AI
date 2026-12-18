/** Pure calendar arithmetic on YYYY-MM-DD strings (no timezone involved). */

const toUtc = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Add calendar months, clamping to the last day (Mar 31 − 1 month = Feb 28/29). */
export function addMonths(date: string, months: number): string {
  const d = toUtc(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fromUtc(d);
}

export const PROGRESS_RANGES = ['1w', '1m', '3m', 'all'] as const;
export type ProgressRange = (typeof PROGRESS_RANGES)[number];

/** First date (inclusive) of a period ending today, or undefined for all time. */
export function rangeStart(range: ProgressRange, today: string): string | undefined {
  switch (range) {
    case '1w':
      return addDays(today, -6);
    case '1m':
      return addDays(addMonths(today, -1), 1);
    case '3m':
      return addDays(addMonths(today, -3), 1);
    case 'all':
      return undefined;
  }
}
