import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const axis = { stroke: 'var(--ink-3)', fontSize: 11, tickLine: false, axisLine: false } as const;

export interface Point {
  label: string;
  value: number | null;
  key?: string;
}

function Tip({ active, payload, fmt, title }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  return (
    <div className="chart-tip">
      <div className="t">{p.label}</div>
      <div className="v">{p.value == null ? 'No data' : fmt(p.value)}</div>
      {title && <div className="xs faint" style={{ marginTop: 2 }}>{title}</div>}
    </div>
  );
}

/** Single-series period bars with average + median reference lines. */
export function PeriodBars({
  data,
  fmt,
  avg,
  med,
  height = 300,
  highlight,
  title,
}: {
  data: Point[];
  fmt: (v: number) => string;
  avg?: number | null;
  med?: number | null;
  height?: number;
  highlight?: string | null;
  title?: string;
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axis} width={56} tickFormatter={(v) => fmt(v)} />
          <Tooltip content={<Tip fmt={fmt} title={title} />} cursor={{ fill: 'var(--surface-2)', radius: 8 }} />
          <Bar dataKey="value" radius={[6, 6, 2, 2]} maxBarSize={44} isAnimationActive animationDuration={700}>
            {data.map((d, i) => (
              <Cell key={i} fill={!highlight || d.key === highlight ? 'var(--chart-bar)' : 'var(--chart-bar-dim)'} />
            ))}
          </Bar>
          {avg != null && <ReferenceLine y={avg} stroke="var(--chart-line)" strokeWidth={1.5} strokeDasharray="5 5" ifOverflow="extendDomain" />}
          {med != null && <ReferenceLine y={med} stroke="var(--gold)" strokeWidth={1.5} strokeDasharray="2 4" ifOverflow="extendDomain" />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Smooth trend area (e.g. consumption per fill, price per liter). */
export function Trend({
  data,
  fmt,
  height = 220,
  color = 'var(--chart-line)',
  id,
  refLine,
}: {
  data: Point[];
  fmt: (v: number) => string;
  height?: number;
  color?: string;
  id: string;
  refLine?: number | null;
}) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axis} width={56} tickFormatter={(v) => fmt(v)} domain={['auto', 'auto']} />
          <Tooltip content={<Tip fmt={fmt} />} cursor={{ stroke: 'var(--hair-2)' }} />
          {refLine != null && <ReferenceLine y={refLine} stroke="var(--ink-3)" strokeDasharray="4 4" />}
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#${id})`}
            connectNulls
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface-solid)', fill: color }}
            animationDuration={800}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Tiny sparkline for stat cards. */
export function Spark({ data, id, color = 'var(--chart-bar)' }: { data: Point[]; id: string; color?: string }) {
  if (data.length < 2) return null;
  return (
    <div style={{ width: '100%', height: 46, marginTop: 10 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} isAnimationActive={false} connectNulls />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
