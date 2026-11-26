import { describe, expect, it } from 'vitest';
import { nextDue, occurrences } from './expenses';
import type { Expense } from './types';

const e = (p: Partial<Expense>): Expense => ({
  id: 'x', carId: 'c', category: 'insurance', title: 't', amount: 100, date: '2025-01-31', recurrence: 'monthly',
  createdAt: 0, updatedAt: 0, sync: 'synced', ...p,
});

describe('expenses', () => {
  it('expands monthly with end-of-month clamping', () => {
    const o = occurrences([e({})], '2025-04-15');
    expect(o.map((x) => x.date)).toEqual(['2025-01-31', '2025-02-28', '2025-03-31']);
  });
  it('respects end date and yearly', () => {
    expect(occurrences([e({ recurrence: 'yearly', date: '2023-05-01' })], '2026-01-01')).toHaveLength(3);
    expect(occurrences([e({ endDate: '2025-02-28' })], '2026-01-01')).toHaveLength(2);
  });
  it('one-time only when in range', () => {
    expect(occurrences([e({ recurrence: 'once', date: '2027-01-01' })], '2026-01-01')).toHaveLength(0);
  });
  it('computes next due', () => {
    expect(nextDue(e({ recurrence: 'yearly', date: '2024-03-10' }), '2026-01-01')).toBe('2026-03-10');
  });
});
