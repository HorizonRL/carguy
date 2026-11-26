import { describe, expect, it } from 'vitest';
import { buildImport, parseCsv } from './importer';

const csv = `Timestamp,Fuel (in Liter),Date,Price,Mileage (since Last Refueling)
22/03/2025 22:02:19,27,22/03/2025,200,677
06/04/2025 22:05:21,28.2,06/04/2025,203.93,706.3
25/11/2026 12:23:09,228,16/11/2026,29,693
`;

describe('importer', () => {
  it('maps Google Form columns, parses d/m/y and fixes swapped liters/price', () => {
    const r = buildImport(parseCsv(csv), { carId: 'c', tankLiters: 36 });
    expect(r.columns).toMatchObject({ timestamp: 0, liters: 1, date: 2, totalPrice: 3, km: 4 });
    expect(r.fills).toHaveLength(3);
    expect(r.fills[1]).toMatchObject({ date: '2025-04-06', liters: 28.2, totalPrice: 203.93, km: 706.3 });
    expect(r.fills[2]).toMatchObject({ date: '2026-11-16', liters: 29, totalPrice: 228 });
    expect(r.fixes).toHaveLength(1);
  });
  it('skips duplicates of existing fills', () => {
    const first = buildImport(parseCsv(csv), { carId: 'c', tankLiters: 36 });
    const again = buildImport(parseCsv(csv), { carId: 'c', tankLiters: 36, existing: first.fills });
    expect(again.fills).toHaveLength(0);
    expect(again.skipped).toHaveLength(3);
  });
});
