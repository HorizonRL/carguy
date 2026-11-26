import type { Expense, ExpenseCategory, Ownership, Recurrence } from './types';

export const CATEGORY_INFO: Record<ExpenseCategory, { label: string; emoji: string; recurrence: Recurrence; hint?: string }> = {
  purchase: { label: 'Purchase price', emoji: '🔑', recurrence: 'once', hint: 'What you paid for the car — counted in total cost of ownership' },
  rental: { label: 'Rental', emoji: '🚘', recurrence: 'monthly', hint: 'Monthly rental fee' },
  lease: { label: 'Lease', emoji: '📄', recurrence: 'monthly', hint: 'Monthly leasing payment' },
  insurance: { label: 'Insurance', emoji: '🛡️', recurrence: 'yearly', hint: 'Mandatory / comprehensive / third-party' },
  garage: { label: 'Garage & repairs', emoji: '🔧', recurrence: 'once', hint: 'Log every garage visit' },
  test: { label: 'Annual test', emoji: '✅', recurrence: 'yearly', hint: 'Yearly roadworthiness test' },
  license: { label: 'License fee', emoji: '🪪', recurrence: 'yearly', hint: 'Yearly registration / license fee' },
  tires: { label: 'Tires', emoji: '🛞', recurrence: 'once' },
  parking: { label: 'Parking', emoji: '🅿️', recurrence: 'once' },
  tolls: { label: 'Tolls', emoji: '🛣️', recurrence: 'once' },
  wash: { label: 'Car wash', emoji: '🫧', recurrence: 'once' },
  fines: { label: 'Fines', emoji: '🚨', recurrence: 'once' },
  accessories: { label: 'Accessories', emoji: '🎒', recurrence: 'once' },
  other: { label: 'Other', emoji: '•', recurrence: 'once' },
};

export const CATEGORIES_FOR: Record<Ownership, ExpenseCategory[]> = {
  owned: ['garage', 'insurance', 'test', 'license', 'purchase', 'tires', 'parking', 'tolls', 'wash', 'fines', 'accessories', 'other'],
  rental: ['rental', 'garage', 'insurance', 'parking', 'tolls', 'wash', 'fines', 'accessories', 'other'],
  leased: ['lease', 'insurance', 'garage', 'parking', 'tolls', 'wash', 'fines', 'accessories', 'other'],
};

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  once: 'One-time',
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  yearly: 'Yearly',
};

const STEP: Record<Recurrence, number> = { once: 0, monthly: 1, quarterly: 3, yearly: 12 };

function addMonths(iso: string, n: number) {
  const y = +iso.slice(0, 4);
  const m = +iso.slice(5, 7) - 1 + n;
  const d = +iso.slice(8, 10);
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface Occurrence {
  expense: Expense;
  date: string;
  amount: number;
}

/** Expand recurring expenses into individual payments up to `until` (inclusive). */
export function occurrences(expenses: Expense[], until: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of expenses) {
    if (e.recurrence === 'once') {
      if (e.date <= until) out.push({ expense: e, date: e.date, amount: e.amount });
      continue;
    }
    const end = e.endDate && e.endDate < until ? e.endDate : until;
    for (let i = 0, d = e.date; d <= end && i < 600; i++, d = addMonths(e.date, i * STEP[e.recurrence])) {
      out.push({ expense: e, date: d, amount: e.amount });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Next upcoming payment date of a recurring expense after `from`. */
export function nextDue(e: Expense, from: string): string | null {
  if (e.recurrence === 'once') return e.date > from ? e.date : null;
  for (let i = 0; i < 600; i++) {
    const d = addMonths(e.date, i * STEP[e.recurrence]);
    if (e.endDate && d > e.endDate) return null;
    if (d > from) return d;
  }
  return null;
}

/** Monthly-equivalent amount of a recurring expense. */
export function monthlyEquivalent(e: Expense): number {
  return e.recurrence === 'once' ? 0 : e.amount / STEP[e.recurrence];
}
