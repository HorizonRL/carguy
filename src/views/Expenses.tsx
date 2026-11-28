import { useMemo, useState } from 'react';
import { CalendarClock, Coins, Fuel, Plus, Receipt, Route, Wallet, Wrench } from 'lucide-react';
import { Callout, Card, Empty, Stat } from '../components/ui';
import { PeriodBars } from '../components/Charts';
import { ExpenseForm } from '../components/ExpenseForm';
import { useAnalysis, useSettings } from '../lib/hooks';
import { useStore, today } from '../lib/store';
import { fmtDate, money, num } from '../lib/format';
import { CATEGORY_INFO, RECURRENCE_LABEL, monthlyEquivalent, nextDue, occurrences } from '../lib/expenses';
import { MONTHS, monthlyBuckets } from '../lib/analytics';
import { mean, median, daysBetween } from '../lib/fuel';
import type { Expense, ExpenseCategory } from '../lib/types';

export function Expenses() {
  const { car, analysis: a } = useAnalysis();
  const s = useSettings();
  const all = useStore((x) => x.expenses);
  const [edit, setEdit] = useState<Expense | ExpenseCategory | 'new' | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [cat, setCat] = useState<ExpenseCategory | null>(null);
  const expenses = useMemo(() => all.filter((e) => e.carId === car?.id), [all, car?.id]);
  const now = today();
  const occ = useMemo(() => occurrences(expenses, now), [expenses, now]);
  const fuelMonthly = useMemo(() => (a ? monthlyBuckets(a) : []), [a]);
  if (!car || !a) return null;

  // ------- month series: fuel + other running costs (purchase excluded)
  const months = new Map<string, { fuel: number; other: number; purchase: number }>();
  const add = (key: string) => months.get(key) ?? months.set(key, { fuel: 0, other: 0, purchase: 0 }).get(key)!;
  fuelMonthly.forEach((b) => (add(b.key).fuel += b.cost));
  occ.forEach((o) => {
    const m = add(o.date.slice(0, 7));
    if (o.expense.category === 'purchase') m.purchase += o.amount;
    else m.other += o.amount;
  });
  const keys = [...months.keys()].sort();
  // fill gaps
  const series: { key: string; fuel: number; other: number; purchase: number }[] = [];
  if (keys.length) {
    let [y, m] = keys[0].split('-').map(Number);
    const [ly, lm] = keys[keys.length - 1].split('-').map(Number);
    while (y < ly || (y === ly && m <= lm)) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      series.push({ key: k, ...(months.get(k) ?? { fuel: 0, other: 0, purchase: 0 }) });
      if (++m > 12) { m = 1; y++; }
    }
  }
  const years = [...new Set(series.map((x) => +x.key.slice(0, 4)))];
  const sel = series.filter((x) => year == null || +x.key.slice(0, 4) === year);
  const running = sel.map((x) => x.fuel + x.other);
  const totalRunning = running.reduce((p, v) => p + v, 0);
  const totalFuel = sel.reduce((p, x) => p + x.fuel, 0);
  const totalOther = sel.reduce((p, x) => p + x.other, 0);
  const purchase = occ.filter((o) => o.expense.category === 'purchase').reduce((p, o) => p + o.amount, 0);
  const allRunning = series.reduce((p, x) => p + x.fuel + x.other, 0);
  const tco = allRunning + purchase;

  const lifetimeKm = car.acquiredOdometer != null ? a.currentOdometer - car.acquiredOdometer : a.totalKm;
  const ownedDays = car.acquiredDate ? Math.max(1, daysBetween(car.acquiredDate, now)) : null;
  const perKm = a.totalKm > 0 ? (series.reduce((p, x) => p + x.fuel, 0) + series.reduce((p, x) => p + x.other, 0)) / a.totalKm : null;

  // ------- category breakdown for the selection
  const byCat = new Map<ExpenseCategory | 'fuel', number>();
  byCat.set('fuel', totalFuel);
  occ.filter((o) => year == null || +o.date.slice(0, 4) === year).forEach((o) => byCat.set(o.expense.category, (byCat.get(o.expense.category) ?? 0) + o.amount));
  const cats = [...byCat.entries()].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
  const maxCat = Math.max(1, ...cats.map(([, v]) => v));

  // ------- upcoming
  const upcoming = expenses
    .map((e) => ({ e, d: nextDue(e, now) }))
    .filter((x): x is { e: Expense; d: string } => !!x.d && daysBetween(now, x.d) <= 90)
    .sort((x, y) => (x.d < y.d ? -1 : 1));
  const licenseUntil = car.registry?.licenseValidUntil;
  const licenseDays = licenseUntil ? daysBetween(now, licenseUntil) : null;

  const list = [...expenses].filter((e) => !cat || e.category === cat).sort((x, y) => (x.date < y.date ? 1 : -1));
  const monthlyFixed = expenses.filter((e) => !e.endDate || e.endDate >= now).reduce((p, e) => p + monthlyEquivalent(e), 0);

  return (
    <div className="stack" style={{ gap: 16 }}>
      {licenseDays != null && licenseDays <= 45 && (
        <Callout tone={licenseDays < 0 ? 'bad' : 'warn'}>
          <b>Annual test & license</b> {licenseDays < 0 ? `expired on ${fmtDate(licenseUntil!)}` : `valid until ${fmtDate(licenseUntil!)} — ${licenseDays} days left`}. (Ministry of Transport registry)
        </Callout>
      )}

      <div className="row wrap" style={{ gap: 10, justifyContent: 'space-between' }}>
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="select" style={{ width: 150, height: 40 }} value={year ?? ''} onChange={(e) => setYear(e.target.value ? +e.target.value : null)}>
            <option value="">All time</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => setEdit('garage')}><Wrench size={15} /> Garage visit</button>
          <button className="btn sm primary" onClick={() => setEdit('new')}><Plus size={15} /> Expense</button>
        </div>
      </div>

      <div className="grid g-4">
        <Stat icon={<Wallet size={14} />} label="Total cost of ownership" value={money(tco, s)} sub={<span>{purchase ? `incl. ${money(purchase, s)} purchase` : 'fuel + all expenses'}</span>} />
        <Stat icon={<Coins size={14} />} label={year ? `Running cost ${year}` : 'Running cost'} value={money(totalRunning, s)} sub={<span>{money(totalFuel, s)} fuel · {money(totalOther, s)} other</span>} />
        <Stat
          icon={<Receipt size={14} />}
          label="Per month"
          value={money(mean(running), s)}
          sub={<span>median {money(median(running), s)} · fixed {money(monthlyFixed, s)}/mo</span>}
        />
        <Stat
          icon={<Route size={14} />}
          label="All-in cost / km"
          value={money(perKm, s, 2)}
          sub={<span>{lifetimeKm > a.totalKm ? `${num(lifetimeKm)} km since you got it` : `${num(a.totalKm)} km logged`}{ownedDays ? ` · ${num(ownedDays / 365.25, 1)} yrs` : ''}</span>}
        />
      </div>

      <div className="grid g-hero">
        <Card className="fade-in">
          <div className="card-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <div className="h2">Running cost per month</div>
              <div className="small faint" style={{ marginTop: 4 }}>Fuel + recurring & one-off expenses{year ? ` · ${year}` : ''} (purchase excluded)</div>
            </div>
            <div className="legend">
              <span><i className="box" style={{ background: 'var(--chart-bar)' }} /> Total</span>
              <span><i className="dash" style={{ borderColor: 'var(--chart-line)' }} /> Average</span>
              <span><i className="dash" style={{ borderColor: 'var(--gold)', borderTopStyle: 'dotted' }} /> Median</span>
            </div>
          </div>
          {sel.length ? (
            <PeriodBars
              data={sel.map((x) => ({ key: x.key, label: year ? MONTHS[+x.key.slice(5) - 1] : `${MONTHS[+x.key.slice(5) - 1]} ${x.key.slice(2, 4)}`, value: x.fuel + x.other }))}
              fmt={(v) => money(v, s)}
              avg={mean(running)}
              med={median(running)}
            />
          ) : (
            <Empty icon={<Coins size={26} />} title="No costs yet" />
          )}
        </Card>
        <Card className="fade-in">
          <div className="h2" style={{ marginBottom: 16 }}>Where the money goes</div>
          <div className="stack" style={{ gap: 12 }}>
            {cats.map(([k, v]) => (
              <div key={k} className="bar-row">
                <span className="row" style={{ gap: 8 }}>
                  <span>{k === 'fuel' ? '⛽' : CATEGORY_INFO[k].emoji}</span>
                  {k === 'fuel' ? 'Fuel' : CATEGORY_INFO[k].label}
                </span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${(v / maxCat) * 100}%` }} /></div>
                <b className="tnum" style={{ textAlign: 'right' }}>{money(v, s)}</b>
              </div>
            ))}
            {!cats.length && <div className="muted small">Nothing in this period.</div>}
          </div>
          {upcoming.length > 0 && (
            <>
              <div className="stat-label" style={{ margin: '22px 0 10px' }}><CalendarClock size={13} /> Coming up · 90 days</div>
              <div className="stack" style={{ gap: 8 }}>
                {upcoming.slice(0, 5).map(({ e, d }) => (
                  <div key={e.id} className="spread small">
                    <span>{CATEGORY_INFO[e.category].emoji} {e.title}</span>
                    <span className="muted tnum">{fmtDate(d, { day: 'numeric', month: 'short' })} · <b style={{ color: 'var(--ink)' }}>{money(e.amount, s)}</b></span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      <Card className="flush fade-in">
        <div className="spread" style={{ padding: '16px 20px', flexWrap: 'wrap', gap: 10 }}>
          <div className="h2">Expense log</div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className={`btn sm ${!cat ? 'primary' : 'ghost'}`} onClick={() => setCat(null)}>All</button>
            {[...new Set(expenses.map((e) => e.category))].map((c) => (
              <button key={c} className={`btn sm ${cat === c ? 'primary' : 'ghost'}`} onClick={() => setCat(c)}>
                {CATEGORY_INFO[c].emoji} {CATEGORY_INFO[c].label}
              </button>
            ))}
          </div>
        </div>
        {!list.length ? (
          <Empty
            icon={<Fuel size={26} />}
            title="No expenses logged"
            text={
              car.ownership === 'owned'
                ? 'Add insurance, the annual test, garage visits and what you paid for the car to see the true cost of ownership.'
                : 'Add the monthly rental / lease payment and other costs to see the true monthly cost.'
            }
            action={<button className="btn grad" onClick={() => setEdit('new')}><Plus size={16} /> Add expense</button>}
          />
        ) : (
          <div className="list">
            <div className="list-row list-head exp-grid">
              <div className="hide-sm">Date</div><div>Expense</div><div className="hide-sm">Repeats</div><div style={{ textAlign: 'right' }}>Amount</div><div className="hide-sm" />
            </div>
            {list.map((e) => (
              <div key={e.id} className="list-row exp-grid" style={{ cursor: 'pointer' }} onClick={() => setEdit(e)}>
                <div className="date-chip hide-sm"><b>{fmtDate(e.date, { day: 'numeric', month: 'short' })}</b><span>{e.date.slice(0, 4)}</span></div>
                <div className="row" style={{ gap: 10, minWidth: 0 }}>
                  <span className="cat-dot">{CATEGORY_INFO[e.category].emoji}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</div>
                    <div className="xs faint" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span className="sm-only">{fmtDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })} · </span>
                      {CATEGORY_INFO[e.category].label}{e.vendor ? ` · ${e.vendor}` : ''}{e.odometer ? ` · ${num(e.odometer)} km` : ''}
                    </div>
                  </div>
                </div>
                <div className="hide-sm small muted">{RECURRENCE_LABEL[e.recurrence]}{e.endDate ? ` → ${fmtDate(e.endDate, { month: 'short', year: 'numeric' })}` : ''}</div>
                <div className="cell-num" style={{ textAlign: 'right' }}>
                  {money(e.amount, s, 2)}
                  {e.recurrence !== 'once' && <div className="sm-only xs faint" style={{ fontWeight: 500 }}>{RECURRENCE_LABEL[e.recurrence]}</div>}
                </div>
                <div className="hide-sm" />
              </div>
            ))}
          </div>
        )}
      </Card>

      {edit && (
        <ExpenseForm
          car={car}
          odometer={a.currentOdometer}
          expense={typeof edit === 'object' ? edit : undefined}
          preset={typeof edit === 'string' && edit !== 'new' ? edit : undefined}
          onClose={() => setEdit(null)}
        />
      )}
    </div>
  );
}
