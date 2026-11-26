import type { Car, FillUp } from './types';
import { getState, uid } from './store';

const PPL: Record<string, number> = { USD: 1.0, CAD: 1.6, AUD: 1.9, EUR: 1.75, GBP: 1.45, CHF: 1.85, ILS: 7.0, JPY: 175, INR: 102, PLN: 6.4, SEK: 18.5, AED: 2.9 };

/** ~2 years of realistic, seasonal fill-ups incl. partials, a missed log and a price trend. */
export function demoFills(car: Car): FillUp[] {
  const out: FillUp[] = [];
  const end = new Date();
  const d = new Date(end);
  d.setMonth(d.getMonth() - 26);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const base = car.fuelType === 'diesel' ? 6.1 : car.fuelType === 'hybrid' ? 4.9 : 7.2;
  const p0 = PPL[getState().settings.currency] ?? 1.6;
  let ppl = p0;
  let i = 0;
  let carry = 0; // fuel burned but not replaced by a partial fill — the next full fill tops it up
  while (d < end) {
    const gap = 6 + Math.floor(rnd() * 9);
    d.setDate(d.getDate() + gap);
    if (d > end) break;
    const month = d.getMonth();
    const season = month === 6 || month === 7 ? 1.08 : month <= 1 || month === 11 ? 1.05 : 1;
    const rate = base * season * (0.93 + rnd() * 0.14);
    const partial = carry === 0 && rnd() < 0.12;
    const maxKm = ((car.tankLiters * 0.92 - carry) / rate) * 100;
    const km = Math.round(Math.min(maxKm, 260 + rnd() * 340 + (month === 7 ? 180 : 0)));
    const burned = (km * rate) / 100;
    let liters = burned + carry;
    if (partial) {
      const frac = 0.45 + rnd() * 0.2;
      carry = burned * (1 - frac) + carry;
      liters = burned * frac;
    } else carry = 0;
    ppl = Math.max(p0 * 0.86, Math.min(p0 * 1.2, ppl + (rnd() - 0.48) * 0.028 * p0));
    liters = Math.min(car.tankLiters * 0.97, Math.round(liters * 100) / 100);
    const iso = d.toISOString().slice(0, 10);
    out.push({
      id: uid(),
      carId: car.id,
      date: iso,
      km,
      liters,
      totalPrice: Math.round(liters * ppl * 100) / 100,
      fullTank: !partial,
      missedPrevious: i === 23,
      station: ['Highway 1', 'City Center', 'North Junction', 'Home', 'Airport Rd'][Math.floor(rnd() * 5)],
      createdAt: i,
      updatedAt: Date.now(),
      sync: 'pending',
    });
    i++;
  }
  return out;
}
