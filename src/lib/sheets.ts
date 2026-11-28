import type { Expense, FillUp, SheetConfig } from './types';

export interface SheetRow {
  id: string;
  date: string;
  km: number;
  liters: number;
  totalPrice: number;
  fullTank: boolean;
  missedPrevious: boolean;
  station?: string;
  note?: string;
  updatedAt?: number;
  odometer?: number;
}

export interface ExpenseRow {
  id: string;
  date: string;
  category: string;
  title: string;
  amount: number;
  recurrence: string;
  endDate?: string;
  odometer?: number;
  vendor?: string;
  note?: string;
  updatedAt?: number;
}

export interface PingResult {
  ok: boolean;
  version?: number;
  spreadsheet?: string;
  tabs?: string[];
  error?: string;
}

export const SCRIPT_VERSION = 4;
/** first connector version that syncs expenses */
export const EXPENSES_VERSION = 3;
/** first connector version that can pair (auto-generate a token) */
export const PAIRING_VERSION = 4;
export type Kind = 'fills' | 'expenses';

export function expensesTab(cfg: Pick<SheetConfig, 'tab'>) {
  return `${cfg.tab} · Expenses`;
}

function validateUrl(url: string) {
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec(\?.*)?$/.test(url.trim())) {
    throw new Error('The URL should be a Google Apps Script web-app URL ending with /exec');
  }
}

async function call<T>(cfg: Pick<SheetConfig, 'url' | 'token'>, body: Record<string, unknown>): Promise<T> {
  validateUrl(cfg.url);
  let res: Response;
  try {
    // Always POST so the token travels in the body, never in a URL.
    // text/plain keeps this a "simple" CORS request (no preflight, which Apps Script can't answer).
    res = await fetch(cfg.url.trim(), {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, token: cfg.token ?? '' }),
    });
  } catch {
    throw new Error(
      'Could not reach the script. Check the deployment is a Web app with access “Anyone” and that the URL ends with /exec.',
    );
  }
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      text.includes('accounts.google.com') || text.includes('Sign in')
        ? 'Google asked for sign-in: set the deployment’s “Who has access” to Anyone.'
        : 'Unexpected response from the script. Make sure you deployed the latest CarGuy code.',
    );
  }
  if (!data.ok) throw new Error(data.error || 'The script returned an error');
  return data as T;
}

export const sheets = {
  ping: (cfg: Pick<SheetConfig, 'url' | 'token'>) => call<PingResult>(cfg, { action: 'ping' }),
  /** v4+: get a freshly generated token on first contact; 'already' when ours is accepted */
  pair: (cfg: Pick<SheetConfig, 'url' | 'token'>) =>
    call<{ paired: 'new' | 'already'; token?: string }>(cfg, { action: 'pair' }),
  list: async (cfg: SheetConfig) => (await call<{ rows: SheetRow[] }>(cfg, { action: 'list', tab: cfg.tab })).rows,
  upsert: (cfg: SheetConfig, rows: SheetRow[]) => call<{ written: number }>(cfg, { action: 'upsert', tab: cfg.tab, rows }),
  remove: (cfg: SheetConfig, ids: string[]) => call<{ deleted: number }>(cfg, { action: 'delete', tab: cfg.tab, ids }),
  listExpenses: async (cfg: SheetConfig) =>
    (await call<{ rows: ExpenseRow[] }>(cfg, { action: 'list', kind: 'expenses', tab: expensesTab(cfg) })).rows,
  upsertExpenses: (cfg: SheetConfig, rows: ExpenseRow[]) =>
    call<{ written: number }>(cfg, { action: 'upsert', kind: 'expenses', tab: expensesTab(cfg), rows }),
  removeExpenses: (cfg: SheetConfig, ids: string[]) =>
    call<{ deleted: number }>(cfg, { action: 'delete', kind: 'expenses', tab: expensesTab(cfg), ids }),
};

export function toRow(f: FillUp, odometer?: number): SheetRow {
  return {
    id: f.id,
    date: f.date,
    km: f.km,
    liters: f.liters,
    totalPrice: f.totalPrice,
    fullTank: f.fullTank,
    missedPrevious: f.missedPrevious,
    station: f.station ?? '',
    note: f.note ?? '',
    updatedAt: f.updatedAt,
    odometer,
  };
}

export function fromRow(r: SheetRow, carId: string): FillUp {
  const now = Date.now();
  return {
    id: r.id,
    carId,
    date: r.date,
    km: Number(r.km) || 0,
    liters: Number(r.liters) || 0,
    totalPrice: Number(r.totalPrice) || 0,
    fullTank: r.fullTank !== false,
    missedPrevious: !!r.missedPrevious,
    station: r.station || undefined,
    note: r.note || undefined,
    createdAt: r.updatedAt || now,
    updatedAt: r.updatedAt || now,
    sync: 'synced',
  };
}

export function expenseToRow(e: Expense): ExpenseRow {
  return {
    id: e.id,
    date: e.date,
    category: e.category,
    title: e.title,
    amount: e.amount,
    recurrence: e.recurrence,
    endDate: e.endDate ?? '',
    odometer: e.odometer,
    vendor: e.vendor ?? '',
    note: e.note ?? '',
    updatedAt: e.updatedAt,
  };
}

export function expenseFromRow(r: ExpenseRow, carId: string): Expense {
  const now = Date.now();
  return {
    id: r.id,
    carId,
    date: r.date,
    category: (r.category || 'other') as Expense['category'],
    title: r.title || '',
    amount: Number(r.amount) || 0,
    recurrence: (['once', 'monthly', 'quarterly', 'yearly'].includes(r.recurrence) ? r.recurrence : 'once') as Expense['recurrence'],
    endDate: r.endDate || undefined,
    odometer: Number(r.odometer) || undefined,
    vendor: r.vendor || undefined,
    note: r.note || undefined,
    createdAt: r.updatedAt || now,
    updatedAt: r.updatedAt || now,
    sync: 'synced',
  };
}
