/** Times entered for a workout logged after training ("Already done?"). */
export interface LoggedTimes {
  startedAt: string;
  completedAt: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Today's date (on this device) at `time` ("HH:mm"). */
function todayAt(time: string, now: Date): Date | undefined {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return undefined;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(m[1]), Number(m[2]));
}

/**
 * Two "HH:mm" times today into ISO start and finish. The server checks the same rules against
 * the user's profile timezone.
 */
export function timesFromInputs(
  start: string,
  end: string,
  now: Date,
): LoggedTimes | { error: string } {
  const s = todayAt(start, now);
  const e = todayAt(end, now);
  if (!s || !e) return { error: 'Enter both times' };
  if (s >= e) return { error: 'Start must be before finish' };
  if (e > now) return { error: "Finish can't be in the future" };
  return { startedAt: s.toISOString(), completedAt: e.toISOString() };
}
