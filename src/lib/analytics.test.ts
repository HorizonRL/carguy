import { describe, expect, it } from 'vitest';
import { analyzeFuel } from './fuel';
import { monthlyBuckets, selectBuckets, summarize, yearlyBuckets } from './analytics';
import type { Car, FillUp } from './types';

const car: Car = {
  id: 'c', vendor: 'V', model: 'M', year: 2020, fuelType: 'petrol', tankLiters: 50,
  initialOdometer: 0, color: '', maintenance: [], ownership: 'owned', createdAt: 0,
};
let n = 0;
const f = (date: string, km: number, liters: number, price = 100): FillUp => ({
  id: String(++n), carId: 'c', date, km, liters, totalPrice: price, fullTank: true, missedPrevious: false,
  createdAt: n, updatedAt: n, sync: 'synced',
});

describe('analytics', () => {
  const a = analyzeFuel(car, [
    f('2025-01-20', 300, 20),
    f('2025-02-09', 600, 42), // 20 days: 11 in Jan, 9 in Feb
    f('2025-04-01', 700, 49),
  ]);
  const monthly = monthlyBuckets(a);

  it('creates continuous months incl. empty ones', () => {
    expect(monthly.map((b) => b.key)).toEqual(['2025-01', '2025-02', '2025-03', '2025-04']);
    expect(monthly[2].stops).toBe(0);
  });

  it('spreads km over driven days and keeps totals', () => {
    const total = monthly.reduce((s, b) => s + b.km, 0);
    expect(total).toBeCloseTo(1600, 6);
    expect(monthly[0].km).toBeCloseTo(300 + 600 * (11 / 20), 6);
    expect(monthly[2].km).toBeGreaterThan(0);
  });

  it('summarizes with avg/median per period', () => {
    const s = summarize(monthly, 'stops');
    expect(s.total).toBe(3);
    expect(s.median).toBe(1);
    expect(s.avg).toBeCloseTo(0.75);
    const c = summarize(monthly, 'consumption');
    expect(c.total).toBeCloseTo((91 / 1300) * 100, 6); // first fill is a baseline
  });

  it('filters by year/month and groups by year', () => {
    expect(selectBuckets(monthly, { grain: 'month', year: 2025, month: 2 })).toHaveLength(1);
    expect(yearlyBuckets(monthly)[0].cost).toBe(300);
  });
});
