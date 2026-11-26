import type { Settings } from './types';

export const CURRENCIES = [
  { code: 'ILS', label: '₪ Israeli Shekel' },
  { code: 'USD', label: '$ US Dollar' },
  { code: 'EUR', label: '€ Euro' },
  { code: 'GBP', label: '£ British Pound' },
  { code: 'CHF', label: 'CHF Swiss Franc' },
  { code: 'CAD', label: '$ Canadian Dollar' },
  { code: 'AUD', label: '$ Australian Dollar' },
  { code: 'JPY', label: '¥ Japanese Yen' },
  { code: 'INR', label: '₹ Indian Rupee' },
  { code: 'PLN', label: 'zł Polish Zloty' },
  { code: 'SEK', label: 'kr Swedish Krona' },
  { code: 'AED', label: 'AED UAE Dirham' },
];

export function money(v: number | null | undefined, s: Settings, digits = 0) {
  if (v == null || !isFinite(v)) return '—';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: s.currency || 'USD',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(v);
  } catch {
    return v.toFixed(digits);
  }
}

export function currencySymbol(s: Settings) {
  try {
    return (
      new Intl.NumberFormat(undefined, { style: 'currency', currency: s.currency || 'USD' })
        .formatToParts(0)
        .find((p) => p.type === 'currency')?.value ?? ''
    );
  } catch {
    return '';
  }
}

export function num(v: number | null | undefined, digits = 0) {
  if (v == null || !isFinite(v)) return '—';
  return v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** consumption stored as L/100km */
export function cons(v: number | null | undefined, s: Settings) {
  if (v == null || !isFinite(v) || v <= 0) return '—';
  return s.consumptionUnit === 'kml' ? num(100 / v, 1) : num(v, 2);
}
export const consUnit = (s: Settings) => (s.consumptionUnit === 'kml' ? 'km/L' : 'L/100km');
export const consValue = (v: number | null, s: Settings) =>
  v == null || v <= 0 ? null : s.consumptionUnit === 'kml' ? 100 / v : v;
/** true when a higher number is better for the current unit */
export const consHigherIsBetter = (s: Settings) => s.consumptionUnit === 'kml';

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—';
  return new Date(iso + 'T00:00:00').toLocaleDateString(undefined, opts);
}

export function relTime(ts?: number) {
  if (!ts) return 'never';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
