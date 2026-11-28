import { useSyncExternalStore } from 'react';
import type { AppState, Car, Expense, FillUp, MaintenanceItem, Settings } from './types';
import { expenseFromRow, expenseToRow, fromRow, sheets, toRow, EXPENSES_VERSION, PAIRING_VERSION } from './sheets';
import { analyzeFuel } from './fuel';
import { maintenanceStatus } from './maintenance';

const KEY = 'carguy:v1';

const defaultSettings: Settings = {
  currency: '',
  consumptionUnit: 'l100',
  theme: 'dark',
  notifications: false,
  onboarded: false,
};

function initial(): AppState {
  return {
    version: 1,
    cars: [],
    fills: [],
    expenses: [],
    activeCarId: null,
    settings: defaultSettings,
    pendingDeletes: {},
    pendingExpenseDeletes: {},
    notified: {},
    cloud: { autoSave: true },
    modifiedAt: 0,
  };
}

/** Fill defaults for state saved by older versions. */
export function normalize(s: Partial<AppState>): AppState {
  const base = initial();
  return {
    ...base,
    ...s,
    cars: (s.cars ?? []).map((c) => ({ ...c, ownership: c.ownership ?? 'owned', maintenance: c.maintenance ?? [] })),
    expenses: s.expenses ?? [],
    settings: { ...defaultSettings, ...s.settings },
    pendingExpenseDeletes: s.pendingExpenseDeletes ?? {},
    cloud: { ...base.cloud, ...s.cloud },
    modifiedAt: s.modifiedAt ?? 0,
  } as AppState;
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial();
    return normalize(JSON.parse(raw));
  } catch {
    return initial();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();
const changeHooks = new Set<() => void>();

/** `touch` = a user-data change (bumps modifiedAt, triggers cloud autosave) */
function set(next: AppState | ((s: AppState) => AppState), touch = true) {
  state = typeof next === 'function' ? next(state) : next;
  if (touch) state = { ...state, modifiedAt: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full / private mode */
  }
  listeners.forEach((l) => l());
  if (touch) changeHooks.forEach((h) => h());
}

export function onDataChange(fn: () => void) {
  changeHooks.add(fn);
  return () => changeHooks.delete(fn);
}

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => sel(state),
  );
}
export const getState = () => state;

export const uid = () =>
  (crypto as any).randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------------- toasts
export type Toast = { id: string; text: string; tone: 'ok' | 'warn' | 'bad' | 'info' };
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
export function toast(text: string, tone: Toast['tone'] = 'ok') {
  const t = { id: uid(), text, tone };
  toasts = [...toasts, t];
  toastListeners.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    toastListeners.forEach((l) => l());
  }, 4200);
}
export function useToasts() {
  return useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toasts,
  );
}

const hasSheet = (carId: string) => !!state.cars.find((c) => c.id === carId)?.sheet?.url;

// ---------------- actions
export const actions = {
  updateSettings(p: Partial<Settings>) {
    set((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  },
  updateCloud(p: Partial<AppState['cloud']>) {
    set((s) => ({ ...s, cloud: { ...s.cloud, ...p } }), false);
  },
  setActiveCar(id: string) {
    set((s) => ({ ...s, activeCarId: id }), false);
  },
  saveCar(car: Car) {
    set((s) => {
      const exists = s.cars.some((c) => c.id === car.id);
      return {
        ...s,
        cars: exists ? s.cars.map((c) => (c.id === car.id ? car : c)) : [...s.cars, car],
        activeCarId: s.activeCarId ?? car.id,
      };
    });
  },
  deleteCar(id: string) {
    set((s) => {
      const cars = s.cars.filter((c) => c.id !== id);
      return {
        ...s,
        cars,
        fills: s.fills.filter((f) => f.carId !== id),
        expenses: s.expenses.filter((f) => f.carId !== id),
        activeCarId: s.activeCarId === id ? cars[0]?.id ?? null : s.activeCarId,
      };
    });
  },
  saveFill(fill: FillUp) {
    const f = { ...fill, updatedAt: Date.now(), sync: 'pending' as const };
    set((s) => {
      const exists = s.fills.some((x) => x.id === f.id);
      return { ...s, fills: exists ? s.fills.map((x) => (x.id === f.id ? f : x)) : [...s.fills, f] };
    });
    checkMaintenance(f.carId);
    autoSync(f.carId);
  },
  deleteFill(id: string) {
    const f = state.fills.find((x) => x.id === id);
    if (!f) return;
    set((s) => ({
      ...s,
      fills: s.fills.filter((x) => x.id !== id),
      pendingDeletes: hasSheet(f.carId)
        ? { ...s.pendingDeletes, [f.carId]: [...(s.pendingDeletes[f.carId] ?? []), id] }
        : s.pendingDeletes,
    }));
    autoSync(f.carId);
  },
  importFills(carId: string, fills: FillUp[]) {
    set((s) => ({ ...s, fills: [...s.fills.filter((f) => f.carId !== carId), ...fills] }));
  },
  addFills(fills: FillUp[]) {
    set((s) => ({ ...s, fills: [...s.fills, ...fills] }));
  },
  saveExpense(e: Expense) {
    const x = { ...e, updatedAt: Date.now(), sync: 'pending' as const };
    set((s) => ({
      ...s,
      expenses: s.expenses.some((y) => y.id === x.id) ? s.expenses.map((y) => (y.id === x.id ? x : y)) : [...s.expenses, x],
    }));
    autoSync(x.carId);
  },
  deleteExpense(id: string) {
    const e = state.expenses.find((x) => x.id === id);
    if (!e) return;
    set((s) => ({
      ...s,
      expenses: s.expenses.filter((x) => x.id !== id),
      pendingExpenseDeletes: hasSheet(e.carId)
        ? { ...s.pendingExpenseDeletes, [e.carId]: [...(s.pendingExpenseDeletes[e.carId] ?? []), id] }
        : s.pendingExpenseDeletes,
    }));
    autoSync(e.carId);
  },
  resetMaintenance(carId: string, itemId: string, odometer: number, date: string) {
    set((s) => ({
      ...s,
      notified: Object.fromEntries(Object.entries(s.notified).filter(([k]) => k !== itemId)),
      cars: s.cars.map((c) =>
        c.id !== carId
          ? c
          : {
              ...c,
              maintenance: c.maintenance.map((m) =>
                m.id !== itemId
                  ? m
                  : { ...m, lastResetOdometer: odometer, lastResetDate: date, history: [{ date, odometer }, ...m.history].slice(0, 50) },
              ),
            },
      ),
    }));
  },
  saveMaintenance(carId: string, item: MaintenanceItem) {
    set((s) => ({
      ...s,
      cars: s.cars.map((c) =>
        c.id !== carId
          ? c
          : {
              ...c,
              maintenance: c.maintenance.some((m) => m.id === item.id)
                ? c.maintenance.map((m) => (m.id === item.id ? item : m))
                : [...c.maintenance, item],
            },
      ),
    }));
  },
  deleteMaintenance(carId: string, itemId: string) {
    set((s) => ({
      ...s,
      cars: s.cars.map((c) => (c.id !== carId ? c : { ...c, maintenance: c.maintenance.filter((m) => m.id !== itemId) })),
    }));
  },
  exportBackup() {
    const { cloud: _c, ...rest } = state;
    return JSON.stringify(rest, null, 2);
  },
  importBackup(json: string) {
    const s = JSON.parse(json) as AppState;
    if (!Array.isArray(s.cars) || !Array.isArray(s.fills)) throw new Error('Not a CarGuy backup');
    set({ ...normalize(s), cloud: state.cloud });
  },
  /** Replace all user data with a cloud snapshot (keeps cloud/session info). */
  replaceData(s: Partial<AppState>) {
    set({ ...normalize(s), cloud: state.cloud, modifiedAt: s.modifiedAt ?? Date.now() }, false);
  },
  resetAll() {
    set({ ...initial(), cloud: state.cloud });
  },
};

// ---------------- maintenance notifications
function checkMaintenance(carId: string) {
  const car = state.cars.find((c) => c.id === carId);
  if (!car) return;
  const a = analyzeFuel(car, state.fills);
  const notified = { ...state.notified };
  let changed = false;
  for (const m of car.maintenance) {
    const st = maintenanceStatus(m, a, car);
    const level = st.state === 'overdue' || st.state === 'due' ? 'due' : st.state === 'soon' ? 'soon' : null;
    if (!level || notified[m.id] === level) continue;
    notified[m.id] = level;
    changed = true;
    const title = `${car.vendor} ${car.model}: ${m.name}`;
    const body =
      level === 'due'
        ? `Treatment is due${st.remainingKm < 0 ? ` — ${Math.abs(Math.round(st.remainingKm)).toLocaleString()} km overdue` : ''}.`
        : `${Math.round(st.remainingKm).toLocaleString()} km left until treatment.`;
    toast(`${title} — ${body}`, level === 'due' ? 'bad' : 'warn');
    if (state.settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch {
        /* some mobile browsers only allow SW notifications */
      }
    }
  }
  if (changed) set((s) => ({ ...s, notified }), false);
}

// ---------------- Google Sheets sync
const syncing = new Set<string>();
/** cars that got new changes while a push was running — pushed again right after */
const rerun = new Set<string>();
const syncListeners = new Set<() => void>();
export function useSyncing(carId: string | null) {
  return useSyncExternalStore(
    (cb) => {
      syncListeners.add(cb);
      return () => syncListeners.delete(cb);
    },
    () => (carId ? syncing.has(carId) : false),
  );
}
function setSyncing(carId: string, on: boolean) {
  on ? syncing.add(carId) : syncing.delete(carId);
  syncListeners.forEach((l) => l());
}

function patchSheet(carId: string, p: Partial<NonNullable<Car['sheet']>>) {
  set((s) => ({
    ...s,
    cars: s.cars.map((c) => (c.id === carId && c.sheet ? { ...c, sheet: { ...c.sheet, ...p } } : c)),
  }), false);
}

function autoSync(carId: string) {
  const car = state.cars.find((c) => c.id === carId);
  if (car?.sheet?.url && car.sheet.autoSync) pushPending(carId).catch(() => {});
}

const supportsExpenses = (car: Car) => (car.sheet?.version ?? 0) >= EXPENSES_VERSION;

/** Push locally pending fills, expenses and deletions to the sheet. */
export async function pushPending(carId: string) {
  const car = state.cars.find((c) => c.id === carId);
  if (!car?.sheet?.url) return;
  if (syncing.has(carId)) {
    rerun.add(carId);
    return;
  }
  rerun.delete(carId);
  const cfg = car.sheet;
  setSyncing(carId, true);
  try {
    const a = analyzeFuel(car, state.fills);
    const odo = new Map(a.fills.map((f) => [f.id, f.odometer]));
    const pending = state.fills.filter((f) => f.carId === carId && f.sync !== 'synced');
    if (pending.length) await sheets.upsert(cfg, pending.map((f) => toRow(f, Math.round(odo.get(f.id) ?? 0))));
    const dels = state.pendingDeletes[carId] ?? [];
    if (dels.length) await sheets.remove(cfg, dels);
    let pendingEx: Expense[] = [];
    let delsEx: string[] = [];
    if (supportsExpenses(car)) {
      pendingEx = state.expenses.filter((e) => e.carId === carId && e.sync !== 'synced');
      if (pendingEx.length) await sheets.upsertExpenses(cfg, pendingEx.map(expenseToRow));
      delsEx = state.pendingExpenseDeletes[carId] ?? [];
      if (delsEx.length) await sheets.removeExpenses(cfg, delsEx);
    }
    // only mark the exact versions we uploaded; anything edited meanwhile stays pending
    const sent = new Map(pending.map((f) => [f.id, f.updatedAt]));
    const sentEx = new Map(pendingEx.map((f) => [f.id, f.updatedAt]));
    set((s) => ({
      ...s,
      fills: s.fills.map((f) => (sent.get(f.id) === f.updatedAt ? { ...f, sync: 'synced' } : f)),
      expenses: s.expenses.map((f) => (sentEx.get(f.id) === f.updatedAt ? { ...f, sync: 'synced' } : f)),
      pendingDeletes: { ...s.pendingDeletes, [carId]: (s.pendingDeletes[carId] ?? []).filter((d) => !dels.includes(d)) },
      pendingExpenseDeletes: {
        ...s.pendingExpenseDeletes,
        [carId]: (s.pendingExpenseDeletes[carId] ?? []).filter((d) => !delsEx.includes(d)),
      },
    }), false);
    patchSheet(carId, { lastSync: Date.now(), lastError: undefined });
  } catch (e: any) {
    set((s) => ({
      ...s,
      fills: s.fills.map((f) => (f.carId === carId && f.sync === 'pending' ? { ...f, sync: 'error' } : f)),
    }), false);
    patchSheet(carId, { lastError: e.message });
    toast(`Sheet sync failed: ${e.message}`, 'bad');
    throw e;
  } finally {
    setSyncing(carId, false);
    if (rerun.has(carId)) pushPending(carId).catch(() => {});
  }
}

function mergeById<T extends { id: string; sync: string; createdAt: number }>(
  local: T[],
  remote: T[],
): T[] {
  const byId = new Map(local.map((f) => [f.id, f]));
  const merged: T[] = [];
  remote.forEach((r, i) => {
    const l = byId.get(r.id);
    if (l && l.sync !== 'synced') merged.push(l);
    else merged.push({ ...r, createdAt: l?.createdAt ?? i });
    byId.delete(r.id);
  });
  // local items never synced stay; synced items missing from the sheet were deleted there
  byId.forEach((f) => f.sync !== 'synced' && merged.push(f));
  return merged;
}

/** Two-way sync: push local changes, then pull the sheet (source of truth for anything not pending locally). */
export async function fullSync(carId: string) {
  let car = state.cars.find((c) => c.id === carId);
  if (!car?.sheet?.url) return;
  try {
    const p = await sheets.ping(car.sheet);
    if (p.version !== car.sheet.version) patchSheet(carId, { version: p.version, spreadsheetName: p.spreadsheet });
    // lock the connector to this CarGuy: the script generates the token, nobody types it
    if (!car.sheet.token && (p.version ?? 0) >= PAIRING_VERSION) {
      try {
        const r = await sheets.pair(car.sheet);
        if (r.token) {
          patchSheet(carId, { token: r.token });
          toast('Sheet connector locked to your CarGuy');
        }
      } catch {
        // locked to a CarGuy on another device/site: its key arrives with your Google backup
        const msg = 'This sheet is locked to your CarGuy on another device. Sign in with Google here to bring its key over.';
        patchSheet(carId, { lastError: msg });
        throw new Error(msg);
      }
    }
  } catch (e: any) {
    if (String(e?.message).startsWith('This sheet is locked')) throw e;
    /* other errors are reported by push/list below */
  }
  await pushPending(carId);
  car = state.cars.find((c) => c.id === carId)!;
  setSyncing(carId, true);
  try {
    const rows = await sheets.list(car.sheet!);
    const fills = mergeById(
      state.fills.filter((f) => f.carId === carId),
      rows.filter((r) => r.date).map((r) => fromRow(r, carId)),
    );
    let expenses = state.expenses.filter((e) => e.carId === carId);
    if (supportsExpenses(car)) {
      const ex = await sheets.listExpenses(car.sheet!);
      expenses = mergeById(expenses, ex.filter((r) => r.date).map((r) => expenseFromRow(r, carId)));
    }
    set((s) => ({
      ...s,
      fills: [...s.fills.filter((f) => f.carId !== carId), ...fills],
      expenses: [...s.expenses.filter((f) => f.carId !== carId), ...expenses],
    }));
    patchSheet(carId, { lastSync: Date.now(), lastError: undefined });
    checkMaintenance(carId);
    return rows.length;
  } catch (e: any) {
    patchSheet(carId, { lastError: e.message });
    throw e;
  } finally {
    setSyncing(carId, false);
  }
}

/** Mark all data of a car as pending, so the next push writes everything (e.g. new empty sheet). */
export function markAllPending(carId: string) {
  set((s) => ({
    ...s,
    fills: s.fills.map((f) => (f.carId === carId ? { ...f, sync: 'pending' } : f)),
    expenses: s.expenses.map((f) => (f.carId === carId ? { ...f, sync: 'pending' } : f)),
  }), false);
}
