import { useMemo, useState } from 'react';
import { BarChart3, CalendarClock, Coins, Droplet, Flame, Fuel, Gauge, MapPin, Route, Snowflake, Sun, TrendingUp } from 'lucide-react';
import { Card, ConsUnitToggle, Delta, Empty, Segmented } from '../components/ui';
import { PeriodBars, Trend } from '../components/Charts';
import { useAnalysis, useSettings } from '../lib/hooks';
import { cons, consHigherIsBetter, consUnit, consValue, fmtDate, money, num } from '../lib/format';
import {
  MONTHS,
  MONTHS_LONG,
  availableYears,
  metricValue,
  monthlyBuckets,
  selectBuckets,
  summarize,
  type Grain,
  type Metric,
} from '../lib/analytics';
import { mean, median } from '../lib/fuel';
import type { Settings } from '../lib/types';

type MainMetric = 'km' | 'cost' | 'stops' | 'consumption';

const META: Record<MainMetric, { label: string; icon: JSX.Element; goodUp: (s: Settings) => boolean }> = {
  km: { label: 'Distance', icon: <Route size={14} />, goodUp: () => true },
  cost: { label: 'Fuel spend', icon: <Coins size={14} />, goodUp: () => false },
  stops: { label: 'Fuel stops', icon: <MapPin size={14} />, goodUp: () => false },
  consumption: { label: 'Consumption', icon: <Flame size={14} />, goodUp: (s) => consHigherIsBetter(s) },
};

function fmtMetric(m: Metric, v: number | null | undefined, s: Settings, compact = false): string {
  if (v == null || !isFinite(v)) return '—';
  switch (m) {
    case 'km':
      return `${num(v)}${compact ? '' : ' km'}`;
    case 'cost':
      return money(v, s);
    case 'stops':
      return num(v, Number.isInteger(v) ? 0 : 1);
    case 'consumption':
      return cons(v, s) + (compact ? '' : ` ${consUnit(s)}`);
    case 'liters':
      return `${num(v, 1)} L`;
    case 'ppl':
      return money(v, s, 2);
  }
}

export function Analytics() {
  const { car, analysis: a } = useAnalysis();
  const s = useSettings();
  const monthly = useMemo(() => (a ? monthlyBuckets(a) : []), [a]);
  const years = useMemo(() => availableYears(monthly), [monthly]);
  const [metric, setMetric] = useState<MainMetric>('km');
  const [grain, setGrain] = useState<Grain>('month');
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);

  if (!car || !a) return null;
  if (a.fills.length < 2) {
    return (
      <Card>
        <Empty icon={<BarChart3 size={28} />} title="Not enough data yet" text="Log at least two fill-ups to unlock period analytics." />
      </Card>
    );
  }

  const single = year != null && month != null;
  const effGrain: Grain = month != null ? 'month' : grain;
  const selected = selectBuckets(monthly, { grain: effGrain, year, month });
  // chart context: a single month is shown highlighted inside its year
  const chartBuckets = single ? selectBuckets(monthly, { grain: 'month', year, month: null }) : selected;
  const highlightKey = single ? `${year}-${String(month).padStart(2, '0')}` : null;
  const per = effGrain === 'month' ? 'month' : 'year';
  const baseline = selectBuckets(monthly, { grain: 'month', year: null, month: null });

  const sums = Object.fromEntries((['km', 'cost', 'stops', 'consumption'] as MainMetric[]).map((m) => [m, summarize(selected, m)])) as Record<MainMetric, ReturnType<typeof summarize>>;
  const baseSums = Object.fromEntries((['km', 'cost', 'stops', 'consumption'] as MainMetric[]).map((m) => [m, summarize(baseline, m)])) as Record<MainMetric, ReturnType<typeof summarize>>;
  const ctxSum = summarize(chartBuckets, metric);

  const toDisplay = (v: number | null) => (metric === 'consumption' ? consValue(v, s) : v);
  const chartData = chartBuckets.map((b) => ({ key: b.key, label: effGrain === 'year' && !single ? b.label : year != null ? MONTHS[(b.month ?? 1) - 1] : b.label, value: toDisplay(metricValue(b, metric)) }));
  const chartFmt = (v: number) => (metric === 'cost' ? money(v, s) : metric === 'consumption' ? num(v, 1) : num(v, metric === 'stops' ? 1 : 0));

  const periodText = single
    ? `${MONTHS_LONG[month! - 1]} ${year}`
    : year != null
      ? `${year} · by month`
      : month != null
        ? `Every ${MONTHS_LONG[month - 1]}`
        : `All time · by ${per}`;

  // ---------- insights (respect year filter)
  const fills = a.fills.filter((f) => (year == null || +f.date.slice(0, 4) === year) && (month == null || +f.date.slice(5, 7) === month));
  const gaps = fills.map((f) => f.daysSincePrev).filter((x): x is number => x != null && x > 0);
  const avgGap = mean(gaps);
  const avgFill = mean(fills.map((f) => f.liters));
  const avgFillPct = mean(fills.map((f) => f.tankPct));
  const cheapest = [...fills].sort((x, y) => x.pricePerLiter - y.pricePerLiter)[0];
  const priciest = [...fills].sort((x, y) => y.pricePerLiter - x.pricePerLiter)[0];
  const stations = new Map<string, number>();
  fills.forEach((f) => f.station && stations.set(f.station, (stations.get(f.station) ?? 0) + 1));
  const favStation = [...stations.entries()].sort((x, y) => y[1] - x[1])[0];
  const last90 = a.fills.filter((f) => (Date.now() - Date.parse(f.date)) / 86400000 <= 90);
  const projectedYear = last90.length ? (last90.reduce((x, f) => x + f.totalPrice, 0) / 90) * 365 : null;
  const projectedKm = last90.length ? (last90.reduce((x, f) => x + f.km, 0) / 90) * 365 : null;
  // seasonality: consumption by calendar month across all years
  const byCal = Array.from({ length: 12 }, (_, i) => {
    const bs = monthly.filter((b) => b.month === i + 1 && b.consKm > 0);
    const km = bs.reduce((x, b) => x + b.consKm, 0);
    return { m: i, rate: km > 0 ? (bs.reduce((x, b) => x + b.consL, 0) / km) * 100 : null };
  }).filter((x) => x.rate != null) as { m: number; rate: number }[];
  const bestCal = [...byCal].sort((x, y) => x.rate - y.rate)[0];
  const worstCal = [...byCal].sort((x, y) => y.rate - x.rate)[0];
  const pplTrend = fills.map((f) => ({ label: fmtDate(f.date, { day: 'numeric', month: 'short', year: '2-digit' }), value: f.pricePerLiter }));
  const pplFirst = pplTrend[0]?.value;
  const pplLast = pplTrend[pplTrend.length - 1]?.value;
  const weekday = Array(7).fill(0);
  fills.forEach((f) => weekday[new Date(f.date + 'T00:00:00').getDay()]++);
  const topDay = weekday.indexOf(Math.max(...weekday));
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const fillCost = fills.length ? fills.reduce((x, f) => x + f.totalPrice, 0) : 0;
  const kmSel = fills.reduce((x, f) => x + f.km, 0);

  return (
    <div className="stack" style={{ gap: 18 }}>
      {/* filters */}
      <div className="row wrap" style={{ gap: 10 }}>
        <select className="select" style={{ width: 150, height: 40 }} value={year ?? ''} onChange={(e) => setYear(e.target.value ? +e.target.value : null)}>
          <option value="">All years</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select className="select" style={{ width: 160, height: 40 }} value={month ?? ''} onChange={(e) => setMonth(e.target.value ? +e.target.value : null)}>
          <option value="">All months</option>
          {MONTHS_LONG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        {month == null && year == null && (
          <Segmented<Grain> value={grain} onChange={setGrain} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />
        )}
        {(year != null || month != null) && (
          <button className="btn sm ghost" onClick={() => { setYear(null); setMonth(null); }}>Reset</button>
        )}
      </div>

      {/* metric tabs */}
      <div className="metric-tabs">
        {(Object.keys(META) as MainMetric[]).map((m) => (
          <button key={m} className={`metric-tab ${metric === m ? 'on' : ''}`} onClick={() => setMetric(m)}>
            <div className="stat-label">{META[m].icon} {META[m].label}</div>
            <div className="v">{fmtMetric(m, sums[m].total, s, false)}</div>
            <div className="xs faint" style={{ marginTop: 4 }}>
              {single ? (
                <span className="row" style={{ gap: 6 }}>
                  vs avg {fmtMetric(m, baseSums[m].avg, s, true)}
                  <Delta
                    value={sums[m].total != null && baseSums[m].avg ? ((sums[m].total! - baseSums[m].avg!) / baseSums[m].avg!) * 100 : null}
                    goodWhenUp={m === 'consumption' ? false : META[m].goodUp(s)}
                  />
                </span>
              ) : (
                <>avg {fmtMetric(m, sums[m].avg, s, true)} · median {fmtMetric(m, sums[m].median, s, true)} / {per}</>
              )}
            </div>
          </button>
        ))}
      </div>

      {/* main chart */}
      <Card className="fade-in">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <div className="h2">{META[metric].label} {metric === 'consumption' ? `(${consUnit(s)})` : ''}</div>
              {metric === 'consumption' && <ConsUnitToggle />}
            </div>
            <div className="small faint" style={{ marginTop: 4 }}>{periodText}</div>
          </div>
          <div className="legend">
            <span><i className="box" style={{ background: 'var(--chart-bar)' }} /> {META[metric].label} per {single ? 'month' : per}</span>
            <span><i className="dash" style={{ borderColor: 'var(--chart-line)' }} /> Average {fmtMetric(metric, ctxSum.avg, s, true)}</span>
            <span><i className="dash" style={{ borderColor: 'var(--gold)', borderTopStyle: 'dotted' }} /> Median {fmtMetric(metric, ctxSum.median, s, true)}</span>
          </div>
        </div>
        <PeriodBars
          data={chartData}
          fmt={chartFmt}
          avg={toDisplay(ctxSum.avg)}
          med={toDisplay(ctxSum.median)}
          highlight={highlightKey}
          title={metric === 'km' ? 'km driven (spread across driving days)' : undefined}
        />
      </Card>

      {/* summary matrix */}
      <Card className="flush fade-in">
        <div style={{ padding: '18px 20px 6px' }}>
          <div className="h2">Period breakdown</div>
          <div className="small faint" style={{ marginTop: 4 }}>
            {single ? `${periodText} compared with your average month` : `${periodText} — ${sums.km.periods} ${per}${sums.km.periods === 1 ? '' : 's'}`}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="matrix">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Total</th>
                <th>{single ? 'Avg month' : `Average / ${per}`}</th>
                <th>{single ? 'Median month' : `Median / ${per}`}</th>
                <th>Highest</th>
                <th>Lowest</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(META) as MainMetric[]).map((m) => {
                const x = sums[m];
                const ref = single ? baseSums[m] : x;
                const hi = m === 'consumption' && consHigherIsBetter(s) ? ref.min : ref.max;
                const lo = m === 'consumption' && consHigherIsBetter(s) ? ref.max : ref.min;
                return (
                  <tr key={m} className={metric === m ? 'on' : ''} onClick={() => setMetric(m)}>
                    <td><span className="row" style={{ gap: 8 }}>{META[m].icon}{META[m].label}</span></td>
                    <td className="tnum b">{fmtMetric(m, x.total, s)}</td>
                    <td className="tnum">{fmtMetric(m, ref.avg, s)}</td>
                    <td className="tnum">{fmtMetric(m, ref.median, s)}</td>
                    <td className="tnum">{hi ? <>{fmtMetric(m, hi.value, s)} <span className="faint xs">{hi.label}</span></> : '—'}</td>
                    <td className="tnum">{lo ? <>{fmtMetric(m, lo.value, s)} <span className="faint xs">{lo.label}</span></> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* insights */}
      <div>
        <div className="eyebrow" style={{ margin: '6px 4px 12px' }}>Insights {year || month ? `· ${periodText}` : ''}</div>
        <div className="grid g-3 insights">
          <Insight icon={<Gauge size={18} />} t="Cost per km" v={kmSel > 0 && a.avgRate ? money(fillCost / kmSel, s, 2) : '—'} sub="fuel only" />
          <Insight icon={<CalendarClock size={18} />} t="Days between fill-ups" v={avgGap ? `${num(avgGap, 1)} days` : '—'} sub={gaps.length ? `median ${num(median(gaps), 0)} days` : undefined} />
          <Insight icon={<Droplet size={18} />} t="Average fill" v={avgFill ? `${num(avgFill, 1)} L` : '—'} sub={avgFillPct ? `${num(avgFillPct * 100)}% of the ${car.tankLiters} L tank` : undefined} />
          <Insight icon={<TrendingUp size={18} />} t="Projected yearly spend" v={projectedYear ? money(projectedYear, s) : '—'} sub={projectedKm ? `≈ ${num(projectedKm)} km/yr at your last-90-day pace` : 'needs fills in last 90 days'} />
          <Insight icon={<Fuel size={18} />} t="Cheapest liter" v={cheapest ? money(cheapest.pricePerLiter, s, 3) : '—'} sub={cheapest ? `${fmtDate(cheapest.date)}${cheapest.station ? ' · ' + cheapest.station : ''}` : undefined} />
          <Insight icon={<Coins size={18} />} t="Most expensive liter" v={priciest ? money(priciest.pricePerLiter, s, 3) : '—'} sub={priciest ? `${fmtDate(priciest.date)}${priciest.station ? ' · ' + priciest.station : ''}` : undefined} />
          <Insight icon={<Snowflake size={18} />} t="Most efficient month (seasonal)" v={bestCal ? MONTHS_LONG[bestCal.m] : '—'} sub={bestCal ? `${cons(bestCal.rate, s)} ${consUnit(s)} across all years` : undefined} />
          <Insight icon={<Sun size={18} />} t="Thirstiest month (seasonal)" v={worstCal ? MONTHS_LONG[worstCal.m] : '—'} sub={worstCal ? `${cons(worstCal.rate, s)} ${consUnit(s)} across all years` : undefined} />
          {favStation ? (
            <Insight icon={<MapPin size={18} />} t="Favorite station" v={favStation[0]} sub={`${favStation[1]} visits · most fills on ${dayNames[topDay]}`} />
          ) : fills.length ? (
            <Insight icon={<MapPin size={18} />} t="Favorite fill day" v={dayNames[topDay]} sub="log stations to see your favorite one" />
          ) : null}
        </div>
      </div>

      <Card className="fade-in">
        <div className="card-head">
          <div>
            <div className="h2">Price per liter</div>
            <div className="small faint" style={{ marginTop: 4 }}>Every fill-up {year || month ? `· ${periodText}` : ''}</div>
          </div>
          {pplFirst && pplLast && (
            <div className="row" style={{ gap: 8 }}>
              <span className="small muted">{money(pplFirst, s, 2)} → {money(pplLast, s, 2)}</span>
              <Delta value={((pplLast - pplFirst) / pplFirst) * 100} goodWhenUp={false} />
            </div>
          )}
        </div>
        <Trend id="pplTrend" data={pplTrend} fmt={(v) => money(v, s, 2)} refLine={a.avgPricePerLiter} />
      </Card>
    </div>
  );
}

function Insight({ icon, t, v, sub }: { icon: JSX.Element; t: string; v: string; sub?: string }) {
  return (
    <div className="insight fade-in">
      <div className="ic">{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div className="t">{t}</div>
        <div className="v">{v}</div>
        {sub && <div className="xs faint" style={{ marginTop: 3 }}>{sub}</div>}
      </div>
    </div>
  );
}
