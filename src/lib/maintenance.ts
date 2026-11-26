import type { Car, MaintenanceItem } from './types';
import type { FuelAnalysis } from './fuel';
import { daysBetween } from './fuel';

export interface MaintenanceStatus {
  drivenKm: number;
  remainingKm: number;
  progress: number; // 0..1+
  state: 'ok' | 'soon' | 'due' | 'overdue';
  /** km per day over the recent window */
  kmPerDay: number | null;
  predictedDate: string | null;
  daysLeft: number | null;
  /** time-based due date if intervalMonths is set */
  timeDueDate: string | null;
}

function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + Math.round(days));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addMonths(date: string, months: number) {
  const d = new Date(date + 'T00:00:00');
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Average km/day over the last ~120 days of logs (falls back to the full history). */
export function kmPerDay(a: FuelAnalysis): number | null {
  const f = a.fills;
  if (f.length < 2) return null;
  const last = f[f.length - 1];
  let startIdx = 0;
  for (let i = f.length - 1; i >= 0; i--) {
    if (daysBetween(f[i].date, last.date) > 120) break;
    startIdx = i;
  }
  if (startIdx === f.length - 1) startIdx = 0;
  const days = daysBetween(f[startIdx].date, last.date);
  if (days <= 0) return null;
  const km = f.slice(startIdx + 1).reduce((s, x) => s + x.km, 0);
  return km / days;
}

export function maintenanceStatus(m: MaintenanceItem, a: FuelAnalysis, _car?: Car): MaintenanceStatus {
  const drivenKm = Math.max(0, a.currentOdometer - m.lastResetOdometer);
  const remainingKm = m.intervalKm - drivenKm;
  const progress = m.intervalKm > 0 ? drivenKm / m.intervalKm : 0;
  const kpd = kmPerDay(a);
  const lastDate = a.fills[a.fills.length - 1]?.date ?? m.lastResetDate;
  const predictedDate = kpd && kpd > 0 && remainingKm > 0 ? addDays(lastDate, remainingKm / kpd) : null;
  const timeDueDate = m.intervalMonths ? addMonths(m.lastResetDate, m.intervalMonths) : null;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let daysLeft: number | null = predictedDate ? daysBetween(todayStr, predictedDate) : null;
  if (timeDueDate) {
    const t = daysBetween(todayStr, timeDueDate);
    daysLeft = daysLeft == null ? t : Math.min(daysLeft, t);
  }
  const timeOverdue = timeDueDate != null && daysBetween(todayStr, timeDueDate) < 0;
  const timeSoon = timeDueDate != null && daysBetween(todayStr, timeDueDate) <= 30;
  let state: MaintenanceStatus['state'] = 'ok';
  if (remainingKm < 0 || timeOverdue) state = 'overdue';
  else if (remainingKm <= Math.max(200, m.alertBeforeKm * 0.25)) state = 'due';
  else if (remainingKm <= m.alertBeforeKm || timeSoon) state = 'soon';
  return { drivenKm, remainingKm, progress, state, kmPerDay: kpd, predictedDate, daysLeft, timeDueDate };
}
