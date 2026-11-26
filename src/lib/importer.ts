/**
 * Import fill-ups from a CSV / a public Google Sheet (e.g. Google Form responses).
 * Columns are detected by header name (English + Hebrew), dates by format,
 * and obvious entry mistakes are auto-fixed and reported.
 */
import type { FillUp } from './types';
import { uid } from './store';

export type Field = 'date' | 'timestamp' | 'km' | 'liters' | 'totalPrice' | 'pricePerLiter' | 'odometer' | 'fullTank' | 'station' | 'note';

const ALIASES: Record<Field, RegExp> = {
  timestamp: /^(timestamp|חותמת זמן)$/i,
  date: /^(date|day|refuel date|fill date|תאריך)/i,
  km: /(km|kms|mileage|distance|trip|kilomet|ק"?מ|נסועה)(?!.*(odo|total))/i,
  liters: /(liter|litre|fuel|volume|ליטר|דלק)/i,
  pricePerLiter: /(price\s*\/\s*l|per liter|ppl|unit price|מחיר לליטר)/i,
  totalPrice: /(price|cost|total|amount|paid|מחיר|סכום|עלות)/i,
  odometer: /(odometer|odo|קילומטראז|מד אוץ)/i,
  fullTank: /(full|מלא)/i,
  station: /(station|location|תחנה)/i,
  note: /(note|comment|הערה|הערות)/i,
};
const ORDER: Field[] = ['timestamp', 'date', 'odometer', 'pricePerLiter', 'liters', 'km', 'totalPrice', 'fullTank', 'station', 'note'];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export function detectColumns(header: string[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {};
  const used = new Set<number>();
  for (const f of ORDER) {
    const i = header.findIndex((h, idx) => !used.has(idx) && ALIASES[f].test(h.trim()));
    if (i >= 0) { map[f] = i; used.add(i); }
  }
  return map;
}

export type DateFormat = 'dmy' | 'mdy' | 'ymd';

export function guessDateFormat(values: string[]): DateFormat {
  let a = false, b = false;
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/);
    if (!m) continue;
    if (m[1].length === 4) return 'ymd';
    if (+m[1] > 12) a = true;
    if (+m[2] > 12) b = true;
  }
  return b && !a ? 'mdy' : 'dmy';
}

export function parseDate(v: string, fmt: DateFormat): string {
  const m = v.trim().match(/^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/);
  if (!m) return '';
  let [y, mo, d] = fmt === 'ymd' ? [m[1], m[2], m[3]] : fmt === 'dmy' ? [m[3], m[2], m[1]] : [m[3], m[1], m[2]];
  if (y.length === 2) y = '20' + y;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return '';
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

export const toNumber = (v: string | undefined) => {
  if (!v) return 0;
  let s = v.replace(/[^0-9.,-]/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
};

export interface ImportResult {
  fills: FillUp[];
  fixes: string[];
  skipped: string[];
  columns: Partial<Record<Field, number>>;
  header: string[];
  dateFormat: DateFormat;
}

export function buildImport(
  rows: string[][],
  opts: { carId: string; tankLiters: number; dateFormat?: DateFormat; existing?: FillUp[] },
): ImportResult {
  const [header = [], ...data] = rows;
  const columns = detectColumns(header);
  const dateCol = columns.date ?? columns.timestamp;
  const fixes: string[] = [];
  const skipped: string[] = [];
  const dateFormat = opts.dateFormat ?? guessDateFormat(data.map((r) => (dateCol != null ? r[dateCol] ?? '' : '')));
  const seen = new Set((opts.existing ?? []).map((f) => `${f.date}|${f.liters}`));
  const fills: FillUp[] = [];
  const cell = (r: string[], f: Field) => (columns[f] != null ? r[columns[f]!] ?? '' : '');

  data.forEach((r, i) => {
    const line = i + 2;
    const date = dateCol != null ? parseDate(r[dateCol] ?? '', dateFormat) : '';
    let liters = toNumber(cell(r, 'liters'));
    let total = toNumber(cell(r, 'totalPrice'));
    const ppl = toNumber(cell(r, 'pricePerLiter'));
    if (!total && ppl && liters) total = ppl * liters;
    const km = toNumber(cell(r, 'km'));
    const odometer = toNumber(cell(r, 'odometer')) || undefined;
    if (!date) return skipped.push(`Row ${line}: no valid date`);
    if (!liters && !total) return skipped.push(`Row ${line}: empty`);
    // liters and price typed into each other's field
    if (liters > opts.tankLiters * 1.3 && total > 0 && total < liters && total <= opts.tankLiters * 1.1) {
      fixes.push(`Row ${line} (${date}): liters and price were swapped (${liters} L / ${total}) — fixed to ${total} L / ${liters}`);
      [liters, total] = [total, liters];
    }
    if (liters > opts.tankLiters * 1.05) fixes.push(`Row ${line} (${date}): ${liters} L is more than the ${opts.tankLiters} L tank — kept, flagged as over capacity`);
    const key = `${date}|${liters}`;
    if (seen.has(key)) return skipped.push(`Row ${line}: duplicate of an existing fill (${date}, ${liters} L)`);
    seen.add(key);
    const full = cell(r, 'fullTank');
    fills.push({
      id: uid(),
      carId: opts.carId,
      date,
      km,
      liters,
      totalPrice: Math.round(total * 100) / 100,
      fullTank: full ? !/^(no|false|0|לא|partial)$/i.test(full.trim()) : true,
      missedPrevious: false,
      odometer,
      station: cell(r, 'station').trim() || undefined,
      note: cell(r, 'note').trim() || undefined,
      createdAt: Date.now() + i,
      updatedAt: Date.now(),
      sync: 'pending',
    });
  });
  return { fills, fixes, skipped, columns, header, dateFormat };
}

/** Public Google Sheet link → CSV text (sheet must be shared "Anyone with the link"). */
export async function fetchGoogleSheetCsv(link: string): Promise<string> {
  const id = link.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1];
  if (!id) throw new Error('Paste a Google Sheets link (docs.google.com/spreadsheets/d/…)');
  const gid = link.match(/[#&?]gid=(\d+)/)?.[1];
  const urls = [
    `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`,
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`,
  ];
  for (const u of urls) {
    try {
      const r = await fetch(u);
      const t = await r.text();
      if (r.ok && !t.trimStart().startsWith('<')) return t;
    } catch {
      /* try next */
    }
  }
  throw new Error('Could not read the sheet. Share it as “Anyone with the link can view”, or download it as CSV and upload the file.');
}
