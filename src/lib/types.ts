export type FuelType = 'petrol' | 'diesel' | 'hybrid' | 'lpg' | 'phev';
export type SyncState = 'pending' | 'synced' | 'error';
export type BodyType = 'hatchback' | 'sedan' | 'wagon' | 'suv' | 'crossover' | 'pickup' | 'van' | 'coupe' | 'convertible' | 'mpv';
export type Ownership = 'owned' | 'rental' | 'leased';

export interface SheetConfig {
  /** Google Apps Script web-app URL (ends with /exec) */
  url: string;
  /** Tab (worksheet) name inside the spreadsheet */
  tab: string;
  /** Optional shared secret, must match the TOKEN script property */
  token?: string;
  autoSync: boolean;
  lastSync?: number;
  lastError?: string;
  spreadsheetName?: string;
  /** connector version reported by the script */
  version?: number;
}

export interface MaintenanceItem {
  id: string;
  name: string;
  /** Interval in km between treatments */
  intervalKm: number;
  /** Odometer reading when the counter was last zeroed */
  lastResetOdometer: number;
  lastResetDate: string;
  /** Start warning when this many km are left */
  alertBeforeKm: number;
  /** Optional time-based interval */
  intervalMonths?: number;
  history: { date: string; odometer: number }[];
}

/** Data pulled from the Israeli Ministry of Transport registry (data.gov.il) */
export interface RegistryInfo {
  manufacturerHe?: string;
  modelCode?: string;
  color?: string;
  tires?: string;
  engineCode?: string;
  ownershipHe?: string;
  onRoad?: string;
  lastTest?: string;
  licenseValidUntil?: string;
  engineCc?: number;
  hp?: number;
  drive?: string;
  bodyHe?: string;
  co2Wltp?: number;
  greenIndex?: number;
  safetyScore?: number;
  fetchedAt: number;
}

export interface Car {
  id: string;
  vendor: string;
  model: string;
  year: number;
  /** Equipment level, e.g. STYLE */
  trim?: string;
  /** Powertrain version from the model DB, e.g. "1.5 Hybrid" — drives tank size & fuel */
  variant?: string;
  nickname?: string;
  plate?: string;
  bodyType?: BodyType;
  fuelType: FuelType;
  /** Usable tank capacity in liters */
  tankLiters: number;
  /** Official (WLTP) combined consumption in L/100km, when known */
  officialRate?: number;
  /** Odometer when tracking in CarGuy started (before the first logged fill) */
  initialOdometer: number;
  /** First odometer reading when you got the car (0 for new) */
  acquiredOdometer?: number;
  acquiredDate?: string;
  ownership: Ownership;
  color: string;
  /** user photo (compressed data URL) */
  photo?: string;
  registry?: RegistryInfo;
  maintenance: MaintenanceItem[];
  sheet?: SheetConfig;
  createdAt: number;
}

export interface FillUp {
  id: string;
  carId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Kilometres driven since the previous refuel */
  km: number;
  liters: number;
  /** Total amount paid */
  totalPrice: number;
  /** Filled until the pump clicked off */
  fullTank: boolean;
  /** A refuel before this one was not logged (breaks the consumption chain) */
  missedPrevious: boolean;
  /** Odometer reading at the pump, if entered — re-anchors the odometer */
  odometer?: number;
  station?: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
  sync: SyncState;
}

export type ExpenseCategory =
  | 'purchase'
  | 'rental'
  | 'lease'
  | 'insurance'
  | 'garage'
  | 'test'
  | 'license'
  | 'tires'
  | 'parking'
  | 'tolls'
  | 'wash'
  | 'fines'
  | 'accessories'
  | 'other';
export type Recurrence = 'once' | 'monthly' | 'quarterly' | 'yearly';

export interface Expense {
  id: string;
  carId: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  /** first (or only) payment date */
  date: string;
  recurrence: Recurrence;
  /** last date a recurring payment applies (inclusive); open-ended when empty */
  endDate?: string;
  odometer?: number;
  vendor?: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
  sync: SyncState;
}

export interface Settings {
  currency: string;
  consumptionUnit: 'l100' | 'kml';
  theme: 'dark' | 'light' | 'system';
  notifications: boolean;
  onboarded: boolean;
}

export interface CloudState {
  clientId?: string;
  user?: { email: string; name: string; picture?: string; sub: string };
  fileId?: string;
  lastSave?: number;
  lastError?: string;
  autoSave: boolean;
}

export interface AppState {
  version: 1;
  cars: Car[];
  fills: FillUp[];
  expenses: Expense[];
  activeCarId: string | null;
  settings: Settings;
  /** ids deleted locally that still need to be removed from the sheet, per car */
  pendingDeletes: Record<string, string[]>;
  pendingExpenseDeletes: Record<string, string[]>;
  /** maintenance alerts already notified: itemId -> level */
  notified: Record<string, 'soon' | 'due'>;
  cloud: CloudState;
  /** last local modification time (for cloud merge) */
  modifiedAt: number;
}
