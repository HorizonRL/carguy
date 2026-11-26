/**
 * Period analytics. Money, liters and stops belong to the day you paid.
 * Distance (and the fuel burned over it) is spread evenly across the days
 * between two refuels, so a month gets the km actually driven in it — not the
 * km of whatever fill happened to land in it.
 */
import type { FuelAnalysis } from './fuel';
import { mean, median } from './fuel';

export type Metric = 'km' | 'cost' | 'stops' | 'consumption' | 'liters' | 'ppl';
export type Grain = 'month' | 'year';

export interface Bucket {
  key: string;
  label: string;
  year: number;
  month: number | null;
  km: number;
  cost: number;
  stops: number;
  liters: number;
  consKm: number;
  consL: number;
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const mk = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

function emptyBucket(year: number, month: number | null): Bucket {
  return {
    key: month ? mk(year, month) : String(year),
    label: month ? `${MONTHS[month - 1]} ${String(year).slice(2)}` : String(year),
    year,
    month,
    km: 0,
    cost: 0,
    stops: 0,
    liters: 0,
    consKm: 0,
    consL: 0,
  };
}

export function metricValue(b: Bucket, m: Metric): number | null {
  switch (m) {
    case 'km':
      return b.km;
    case 'cost':
      return b.cost;
    case 'stops':
      return b.stops;
    case 'liters':
      return b.liters;
    case 'ppl':
      return b.liters > 0 ? b.cost / b.liters : null;
    case 'consumption':
      return b.consKm > 0 ? (b.consL / b.consKm) * 100 : null;
  }
}

/** Continuous month buckets from the first to the last logged month. */
export function monthlyBuckets(a: FuelAnalysis): Bucket[] {
  if (!a.fills.length) return [];
  const map = new Map<string, Bucket>();
  const first = a.fills[0].date;
  const last = a.fills[a.fills.length - 1].date;
  let y = +first.slice(0, 4);
  let m = +first.slice(5, 7);
  const ly = +last.slice(0, 4);
  const lm = +last.slice(5, 7);
  while (y < ly || (y === ly && m <= lm)) {
    map.set(mk(y, m), emptyBucket(y, m));
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  const at = (date: string) => map.get(date.slice(0, 7))!;

  a.fills.forEach((f, i) => {
    const b = at(f.date);
    b.cost += f.totalPrice;
    b.stops += 1;
    b.liters += f.liters;
    const prev = a.fills[i - 1];
    const days = prev ? Math.max(0, Math.round((Date.parse(f.date) - Date.parse(prev.date)) / 86400000)) : 0;
    if (!prev || days <= 1) {
      b.km += f.km;
      if (f.rate != null) {
        b.consKm += f.km;
        b.consL += f.fuelBurned ?? 0;
      }
      return;
    }
    // spread across (prev.date, f.date]
    const kmDay = f.km / days;
    const lDay = (f.fuelBurned ?? 0) / days;
    const start = Date.parse(prev.date);
    for (let d = 1; d <= days; d++) {
      const iso = new Date(start + d * 86400000).toISOString().slice(0, 10);
      const bb = map.get(iso.slice(0, 7));
      if (!bb) continue;
      bb.km += kmDay;
      if (f.rate != null) {
        bb.consKm += kmDay;
        bb.consL += lDay;
      }
    }
  });
  return [...map.values()];
}

export function yearlyBuckets(monthly: Bucket[]): Bucket[] {
  const map = new Map<number, Bucket>();
  for (const b of monthly) {
    const y = map.get(b.year) ?? emptyBucket(b.year, null);
    y.km += b.km;
    y.cost += b.cost;
    y.stops += b.stops;
    y.liters += b.liters;
    y.consKm += b.consKm;
    y.consL += b.consL;
    map.set(b.year, y);
  }
  return [...map.values()];
}

export interface Summary {
  total: number | null;
  avg: number | null;
  median: number | null;
  min: { value: number; label: string } | null;
  max: { value: number; label: string } | null;
  periods: number;
}

export function summarize(buckets: Bucket[], metric: Metric): Summary {
  const vals = buckets
    .map((b) => ({ v: metricValue(b, metric), label: b.label }))
    .filter((x): x is { v: number; label: string } => x.v != null);
  let total: number | null;
  if (metric === 'consumption') {
    const km = buckets.reduce((a, b) => a + b.consKm, 0);
    const l = buckets.reduce((a, b) => a + b.consL, 0);
    total = km > 0 ? (l / km) * 100 : null;
  } else if (metric === 'ppl') {
    const l = buckets.reduce((a, b) => a + b.liters, 0);
    total = l > 0 ? buckets.reduce((a, b) => a + b.cost, 0) / l : null;
  } else {
    total = buckets.reduce((a, b) => a + (metricValue(b, metric) ?? 0), 0);
  }
  const sorted = [...vals].sort((a, b) => a.v - b.v);
  return {
    total,
    avg: mean(vals.map((x) => x.v)),
    median: median(vals.map((x) => x.v)),
    min: sorted.length ? { value: sorted[0].v, label: sorted[0].label } : null,
    max: sorted.length ? { value: sorted[sorted.length - 1].v, label: sorted[sorted.length - 1].label } : null,
    periods: vals.length,
  };
}

export interface PeriodQuery {
  grain: Grain;
  year: number | null;
  month: number | null;
}

/** Filter + group the monthly series by the user's period selection. */
export function selectBuckets(monthly: Bucket[], q: PeriodQuery): Bucket[] {
  let rows = monthly;
  if (q.year != null) rows = rows.filter((b) => b.year === q.year);
  if (q.month != null) rows = rows.filter((b) => b.month === q.month);
  if (q.grain === 'year' && q.month == null) return yearlyBuckets(rows);
  return rows;
}

export function availableYears(monthly: Bucket[]): number[] {
  return [...new Set(monthly.map((b) => b.year))];
}
