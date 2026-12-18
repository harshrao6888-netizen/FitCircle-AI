import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TrendPoint {
  /** YYYY-MM-DD or ISO timestamp. */
  x: string;
  y: number;
}

export interface TrendChartProps {
  data: TrendPoint[];
  /** Formats a value for the tooltip and axis, e.g. "62.5 kg". */
  format: (v: number) => string;
  /** Optional dashed reference line (e.g. target weight), labeled with name and value. */
  reference?: { y: number; label: string };
  height?: number;
  /** Screen-reader summary; the page always shows the same data as a list or table. */
  label: string;
}

const toTime = (x: string) => Date.parse(x.length === 10 ? `${x}T12:00:00` : x);
const dayLabel = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function TrendTooltip({
  active,
  payload,
  format,
}: {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
  format: (v: number) => string;
}) {
  const p = payload?.[0];
  if (!active || !p) return null;
  const point = p.payload as { t: number; y: number };
  return (
    <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md">
      <p className="text-sm font-semibold tabular-nums">{format(point.y)}</p>
      <p className="text-muted-foreground">
        {new Date(point.t).toLocaleDateString(undefined, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })}
      </p>
    </div>
  );
}

/**
 * Single-series trend over time: 2px line, ≥8px points, hairline grid, crosshair tooltip.
 * Colour comes from --chart-1 (validated for both themes).
 */
export default function TrendChart({
  data,
  format,
  reference,
  height = 220,
  label,
}: TrendChartProps) {
  const points = data.map((d) => ({ t: toTime(d.x), y: d.y })).sort((a, b) => a.t - b.t);

  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={
              points.length > 1
                ? ['dataMin', 'dataMax']
                : [points[0]!.t - 864e5, points[0]!.t + 864e5]
            }
            tickFormatter={dayLabel}
            tick={{ fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            minTickGap={24}
          />
          <YAxis
            domain={['auto', 'auto']}
            allowDecimals={false}
            tickFormatter={(v: number) => format(v)}
            tick={{ fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
            width={64}
            tickCount={4}
          />
          <Tooltip
            content={({ active, payload }) => (
              <TrendTooltip active={active} payload={payload} format={format} />
            )}
            cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }}
            isAnimationActive={false}
          />
          {reference && (
            <ReferenceLine
              y={reference.y}
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
              label={{
                value: `${reference.label} ${format(reference.y)}`,
                position: 'insideTopRight',
                fill: 'var(--muted-foreground)',
                fontSize: 11,
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="y"
            stroke="var(--chart-1)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--card)', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: 'var(--chart-1)', stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
