import { useEffect, useState } from 'react';
import { formatClock } from '../session';

/** Time since the workout started, updated every second. */
export function ElapsedTime({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <time className="tabular-nums" dateTime={since}>
      {formatClock((now - Date.parse(since)) / 1000)}
    </time>
  );
}
