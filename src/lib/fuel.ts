/**
 * Fuel consumption engine.
 *
 * Method: "full-to-full" segments, aware of the tank capacity.
 *  - Consumption can only be known exactly between two FULL fills: all fuel
 *    added in between (partials + the closing full fill) was burned over all
 *    km driven in between.
 *  - Partial fills ("not to the top") stay in an open segment until the next
 *    full fill closes it, so they never distort the result.
 *  - A fill marked "missed previous" breaks the chain: its km/liters cannot be
 *    trusted, and the chain restarts at the next full fill.
 *  - Tank capacity is used to estimate the real level in the tank before/after
 *    each fill (a full fill means level-before = tank - liters, exactly), to
 *    detect impossible entries (more liters than the tank holds), to detect
 *    probably-missed fills (km driven needs more fuel than a full tank holds),
 *    and to estimate the remaining range.
 *  - Segments whose consumption is wildly off the car's median are flagged as
 *    outliers and excluded from averages (typo / forgot to log / jerrycan).
 */
import type { Car, FillUp, FuelType } from './types';

export type FillFlag =
  | 'baseline'
  | 'partial'
  | 'missedPrevious'
  | 'overCapacity'
  | 'nearEmpty'
  | 'outlier'
  | 'openSegment'
  | 'zeroKm'
  | 'possibleMissedFill';

export interface ComputedFill extends FillUp {
  index: number;
  odometer: number;
  pricePerLiter: number;
  tankPct: number;
  segmentId: number | null;
  /** L/100km of the closed, non-outlier segment this fill belongs to */
  rate: number | null;
  /** fuel burned over this fill's km, using its segment rate */
  fuelBurned: number | null;
  levelBefore: number;
  levelAfter: number;
  daysSincePrev: number | null;
  costPerKm: number | null;
  flags: FillFlag[];
}

export interface Segment {
  id: number;
  fillIds: string[];
  km: number;
  liters: number;
  rate: number;
  startDate: string;
  endDate: string;
  outlier: boolean;
}

export interface FuelAnalysis {
  fills: ComputedFill[];
  segments: Segment[];
  validSegments: Segment[];
  /** distance-weighted L/100km over all valid segments */
  avgRate: number | null;
  medianRate: number | null;
  /** weighted over the last 3 valid segments */
  recentRate: number | null;
  bestRate: number | null;
  worstRate: number | null;
  /** rate used for estimates (data-derived if possible, else a fuel-type default) */
  refRate: number;
  refRateIsDefault: boolean;
  currentOdometer: number;
  estimatedLevel: number;
  estimatedRange: number;
  totalKm: number;
  totalLiters: number;
  totalCost: number;
  avgPricePerLiter: number | null;
  costPerKm: number | null;
}

export const DEFAULT_RATE: Record<FuelType, number> = {
  petrol: 7.5,
  diesel: 6.0,
  hybrid: 5.0,
  phev: 4.5,
  lpg: 9.5,
};

const OUTLIER_LOW = 0.5;
const OUTLIER_HIGH = 2.0;
const ABS_MIN_RATE = 1.5;
const ABS_MAX_RATE = 40;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function daysBetween(a: string, b: string): number {
  const da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const db = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((db - da) / 86400000);
}

export function sortFills<T extends FillUp>(fills: T[]): T[] {
  return [...fills].sort((a, b) =>
    a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1,
  );
}

function weightedRate(segs: Segment[]): number | null {
  const km = segs.reduce((a, s) => a + s.km, 0);
  const l = segs.reduce((a, s) => a + s.liters, 0);
  return km > 0 ? (l / km) * 100 : null;
}

export function analyzeFuel(car: Car, rawFills: FillUp[]): FuelAnalysis {
  const tank = Math.max(1, car.tankLiters || 50);
  const sorted = sortFills(rawFills.filter((f) => f.carId === car.id));

  // ---- pass 1: basics
  let odo = car.initialOdometer || 0;
  const fills: ComputedFill[] = sorted.map((f, i) => {
    let km = Math.max(0, Number(f.km) || 0);
    const reading = Number(f.odometer) || 0;
    // an odometer reading entered at the pump fills in a missing trip value and re-anchors drift
    if (reading > odo && km <= 0) km = reading - odo;
    odo = reading > 0 ? reading : odo + km;
    const prev = sorted[i - 1];
    return {
      ...f,
      km,
      index: i,
      odometer: odo,
      pricePerLiter: f.liters > 0 ? f.totalPrice / f.liters : 0,
      tankPct: f.liters / tank,
      segmentId: null,
      rate: null,
      fuelBurned: null,
      levelBefore: 0,
      levelAfter: 0,
      daysSincePrev: prev ? daysBetween(prev.date, f.date) : null,
      costPerKm: null,
      flags: [],
    };
  });

  // ---- pass 2: full-to-full segments
  const segments: Segment[] = [];
  // The tank level before the first logged fill is unknown, so the first fill is only a baseline
  // (strict full-to-full): measuring it would assume the tank was full at an unlogged refuel.
  let chainValid = false;
  let pending: ComputedFill[] = [];
  for (const f of fills) {
    if (f.missedPrevious) {
      f.flags.push('missedPrevious');
      chainValid = false;
      pending = [];
    }
    if (f.km <= 0) f.flags.push('zeroKm');
    if (!chainValid) {
      if (!f.flags.includes('baseline')) f.flags.push('baseline');
      if (f.fullTank) {
        chainValid = true;
        pending = [];
      }
      continue;
    }
    pending.push(f);
    if (f.fullTank) {
      const km = pending.reduce((a, p) => a + p.km, 0);
      const liters = pending.reduce((a, p) => a + p.liters, 0);
      if (km > 0 && liters > 0) {
        const seg: Segment = {
          id: segments.length,
          fillIds: pending.map((p) => p.id),
          km,
          liters,
          rate: (liters / km) * 100,
          startDate: pending[0].date,
          endDate: f.date,
          outlier: false,
        };
        segments.push(seg);
        pending.forEach((p) => (p.segmentId = seg.id));
      } else if (pending.length === 1) {
        f.flags.push('baseline');
      }
      pending = [];
    } else {
      f.flags.push('partial');
    }
  }
  pending.forEach((p) => p.flags.push('openSegment'));

  // ---- pass 3: outliers
  const med = median(segments.map((s) => s.rate));
  const fillById = new Map(fills.map((f) => [f.id, f]));
  for (const s of segments) {
    // a fill larger than the tank is physically impossible in a full-to-full chain
    const impossible = s.fillIds.some((id) => fillById.get(id)!.liters > tank * 1.05);
    const absBad = impossible || s.rate < ABS_MIN_RATE || s.rate > ABS_MAX_RATE;
    const relBad =
      med != null && segments.length >= 3 && (s.rate < med * OUTLIER_LOW || s.rate > med * OUTLIER_HIGH);
    s.outlier = absBad || relBad;
  }
  const validSegments = segments.filter((s) => !s.outlier);
  const segById = new Map(segments.map((s) => [s.id, s]));

  const avgRate = weightedRate(validSegments);
  const refRateIsDefault = avgRate == null;
  const refRate = avgRate ?? DEFAULT_RATE[car.fuelType] ?? 7.5;

  for (const f of fills) {
    if (f.segmentId == null) continue;
    const s = segById.get(f.segmentId)!;
    if (s.outlier) {
      f.flags.push('outlier');
    } else {
      f.rate = s.rate;
      f.fuelBurned = (f.km * s.rate) / 100;
    }
  }

  // ---- pass 4: capacity checks + tank level model
  let level = tank;
  for (const f of fills) {
    if (f.liters > tank * 1.05) f.flags.push('overCapacity');
    if (f.fullTank && f.liters >= tank * 0.88 && f.liters <= tank * 1.05) f.flags.push('nearEmpty');
    const needed = (f.km * refRate) / 100;
    const threshold = refRateIsDefault ? 1.35 : 1.15;
    if (!f.missedPrevious && f.km > 0 && needed > tank * threshold) f.flags.push('possibleMissedFill');

    const burned = (f.km * (f.rate ?? refRate)) / 100;
    if (f.fullTank) {
      // exact: the pump filled the tank to the top, so whatever went in was missing
      f.levelBefore = Math.max(0, tank - f.liters);
      f.levelAfter = tank;
    } else {
      f.levelBefore = Math.max(0, level - burned);
      f.levelAfter = Math.min(tank, f.levelBefore + f.liters);
    }
    level = f.levelAfter;
    f.costPerKm = f.km > 0 && f.rate != null ? (f.rate / 100) * f.pricePerLiter : null;
  }

  const rates = validSegments.map((s) => s.rate);
  const totalKm = fills.reduce((a, f) => a + f.km, 0);
  const totalLiters = fills.reduce((a, f) => a + f.liters, 0);
  const totalCost = fills.reduce((a, f) => a + f.totalPrice, 0);
  const avgPricePerLiter = totalLiters > 0 ? totalCost / totalLiters : null;
  const last = fills[fills.length - 1];
  const estimatedLevel = last ? last.levelAfter : tank;

  return {
    fills,
    segments,
    validSegments,
    avgRate,
    medianRate: median(rates),
    recentRate: weightedRate(validSegments.slice(-3)),
    bestRate: rates.length ? Math.min(...rates) : null,
    worstRate: rates.length ? Math.max(...rates) : null,
    refRate,
    refRateIsDefault,
    currentOdometer: odo,
    estimatedLevel,
    estimatedRange: (estimatedLevel / refRate) * 100,
    totalKm,
    totalLiters,
    totalCost,
    avgPricePerLiter,
    costPerKm: avgRate != null && avgPricePerLiter != null ? (avgRate / 100) * avgPricePerLiter : null,
  };
}

/** Run the engine with a draft fill appended / replaced, return the draft's computed view. */
export function previewFill(car: Car, fills: FillUp[], draft: FillUp): { fill: ComputedFill; analysis: FuelAnalysis } | null {
  const others = fills.filter((f) => f.id !== draft.id);
  const analysis = analyzeFuel(car, [...others, draft]);
  const fill = analysis.fills.find((f) => f.id === draft.id);
  return fill ? { fill, analysis } : null;
}

export const FLAG_INFO: Record<FillFlag, { label: string; tone: 'info' | 'warn' | 'bad'; text: string }> = {
  baseline: {
    label: 'Baseline',
    tone: 'info',
    text: 'Starting point of a measurement chain — consumption is measured from here to the next full fill.',
  },
  partial: {
    label: 'Partial',
    tone: 'info',
    text: 'Not filled to the top. Its fuel is merged into the next full-to-full measurement.',
  },
  openSegment: {
    label: 'Awaiting full fill',
    tone: 'info',
    text: 'Consumption will be calculated once the tank is filled to full.',
  },
  missedPrevious: {
    label: 'Missed log',
    tone: 'warn',
    text: 'A previous refuel was not logged, so this interval is excluded from consumption.',
  },
  overCapacity: {
    label: 'Over capacity',
    tone: 'bad',
    text: 'More liters than the tank can hold. Check the entry or the tank size of this car.',
  },
  nearEmpty: {
    label: 'Ran near empty',
    tone: 'warn',
    text: 'The tank was almost empty before this fill (≥ 88 % of capacity added).',
  },
  outlier: {
    label: 'Outlier',
    tone: 'warn',
    text: 'Consumption for this interval is far from the car’s norm and is excluded from averages.',
  },
  zeroKm: { label: 'No km', tone: 'info', text: 'No distance entered for this fill.' },
  possibleMissedFill: {
    label: 'Missed fill?',
    tone: 'warn',
    text: 'The distance driven needs more fuel than a full tank holds — a refuel was probably not logged.',
  },
};
