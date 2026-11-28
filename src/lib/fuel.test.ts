import { describe, expect, it } from 'vitest';
import { analyzeFuel } from './fuel';
import type { Car, FillUp } from './types';

const car: Car = {
  id: 'c1',
  vendor: 'Toyota',
  model: 'Corolla',
  year: 2020,
  fuelType: 'petrol',
  tankLiters: 50,
  initialOdometer: 10000,
  color: '#fff',
  maintenance: [], ownership: 'owned',
  createdAt: 0,
};

let n = 0;
function fill(date: string, km: number, liters: number, opts: Partial<FillUp> = {}): FillUp {
  n++;
  return {
    id: 'f' + n,
    carId: 'c1',
    date,
    km,
    liters,
    totalPrice: liters * 7,
    fullTank: true,
    missedPrevious: false,
    createdAt: n,
    updatedAt: n,
    sync: 'synced',
    ...opts,
  };
}

describe('analyzeFuel', () => {
  it('computes full-to-full consumption', () => {
    const a = analyzeFuel(car, [fill('2025-01-01', 500, 35), fill('2025-01-10', 600, 42)]);
    // first fill is only a baseline: the level before it is unknown
    expect(a.fills[0].flags).toContain('baseline');
    expect(a.segments).toHaveLength(1);
    expect(a.avgRate).toBeCloseTo((42 / 600) * 100, 5);
    expect(a.currentOdometer).toBe(11100);
  });

  it('does not measure a partial first fill against an unknown starting level', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-01', 400, 15, { fullTank: false }), // started logging mid-tank
      fill('2025-01-05', 300, 20), // first full fill = baseline
      fill('2025-01-10', 500, 35),
    ]);
    expect(a.segments).toHaveLength(1);
    expect(a.avgRate).toBeCloseTo(7, 5);
  });

  it('ignores fuel left in the tank: liters at a full fill = fuel burned since the last full fill', () => {
    // true rate 5 L/100 on a 50 L tank; arrive with very different leftovers each time
    const a = analyzeFuel(car, [
      fill('2025-01-01', 0, 30), // baseline
      fill('2025-01-08', 800, 40), // 40 L burned over 800 km, 10 L were still in the tank
      fill('2025-01-10', 100, 5), // top-up after 100 km, 45 L still in the tank
      fill('2025-01-20', 600, 30, { fullTank: false }),
      fill('2025-01-25', 200, 10), // closes a 800 km / 40 L segment through the partial
    ]);
    expect(a.segments.map((s) => s.rate)).toEqual([5, 5, 5]);
    expect(a.avgRate).toBeCloseTo(5, 9);
  });

  it('merges partial fills into the next full fill', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-01', 0, 40), // baseline
      fill('2025-01-05', 300, 10, { fullTank: false }),
      fill('2025-01-10', 400, 39),
    ]);
    expect(a.segments).toHaveLength(1);
    expect(a.segments[0].km).toBe(700);
    expect(a.segments[0].liters).toBe(49);
    expect(a.avgRate).toBeCloseTo(7, 5);
    expect(a.fills[1].flags).toContain('partial');
    expect(a.fills[1].rate).toBeCloseTo(7, 5);
  });

  it('keeps trailing partials open (no fake consumption)', () => {
    const a = analyzeFuel(car, [fill('2025-01-01', 0, 40), fill('2025-01-05', 300, 10, { fullTank: false })]);
    expect(a.segments).toHaveLength(0);
    expect(a.fills[1].flags).toContain('openSegment');
    expect(a.refRateIsDefault).toBe(true);
  });

  it('breaks the chain on a missed log and re-anchors on next full', () => {
    const a = analyzeFuel(car, [
      fill('2024-12-20', 0, 30), // baseline
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 900, 45, { missedPrevious: true }),
      fill('2025-01-20', 500, 36),
    ]);
    expect(a.segments).toHaveLength(2);
    expect(a.fills[2].flags).toContain('baseline');
    expect(a.fills[2].segmentId).toBeNull();
    expect(a.segments[1].km).toBe(500);
  });

  it('flags over-capacity and outliers, excluding outliers from averages', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 500, 36),
      fill('2025-01-20', 500, 34),
      fill('2025-01-30', 500, 70), // impossible: 70L in a 50L tank, 14 L/100
    ]);
    expect(a.fills[3].flags).toContain('overCapacity');
    expect(a.fills[3].flags).toContain('outlier');
    expect(a.avgRate).toBeCloseTo((105 / 1500) * 100, 5);
  });

  it('detects probably-missed fills using tank capacity', () => {
    const a = analyzeFuel(car, [
      fill('2024-12-20', 0, 30), // baseline
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 500, 35),
      fill('2025-01-30', 1400, 40), // 1400km needs ~98L, tank is 50L
    ]);
    expect(a.fills[3].flags).toContain('possibleMissedFill');
  });

  it('uses tank capacity to know the level before a full fill', () => {
    const a = analyzeFuel(car, [fill('2025-01-01', 500, 42)]);
    expect(a.fills[0].levelBefore).toBe(8);
    expect(a.fills[0].levelAfter).toBe(50);
    expect(a.fills[0].flags).not.toContain('nearEmpty');
    const b = analyzeFuel(car, [fill('2025-01-01', 600, 46)]);
    expect(b.fills[0].flags).toContain('nearEmpty');
  });

  it('estimates the level after a partial fill', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 500, 35),
      fill('2025-01-15', 200, 10, { fullTank: false }),
    ]);
    // refRate = 7 L/100 -> burned 14L from 50 = 36, +10 = 46
    expect(a.fills[2].levelBefore).toBeCloseTo(36, 5);
    expect(a.fills[2].levelAfter).toBeCloseTo(46, 5);
    expect(a.estimatedRange).toBeCloseTo((46 / 7) * 100, 3);
  });

  it('derives km from an odometer reading and re-anchors the odometer', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 0, 42, { odometer: 11100 }),
      fill('2025-01-20', 500, 35, { odometer: 11650 }),
    ]);
    expect(a.fills[1].km).toBe(600);
    expect(a.fills[2].odometer).toBe(11650);
    expect(a.currentOdometer).toBe(11650);
  });

  it('handles same-day fills and unsorted input', () => {
    const a = analyzeFuel(car, [
      fill('2025-01-10', 600, 42),
      fill('2025-01-01', 500, 35),
      fill('2025-01-10', 0, 2, { fullTank: true }),
    ]);
    expect(a.fills.map((f) => f.km)).toEqual([500, 600, 0]);
    expect(a.fills[2].flags).toContain('zeroKm');
  });
});
