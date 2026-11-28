import { useMemo } from 'react';
import { Activity, CalendarDays, Fuel, Gauge, MapPin, Plus, Receipt, Route, Wrench } from 'lucide-react';
import { Callout, Card, ConsUnitToggle, Delta, Empty, Ring, Stat } from '../components/ui';
import { Spark, Trend } from '../components/Charts';
import { useAnalysis, useSettings } from '../lib/hooks';
import { cons, consHigherIsBetter, consUnit, consValue, fmtDate, money, num } from '../lib/format';
import { metricValue, monthlyBuckets } from '../lib/analytics';
import { maintenanceStatus } from '../lib/maintenance';
import { actions, getState, markAllPending, toast } from '../lib/store';
import { demoFills } from '../lib/demo';
import { FLAG_INFO } from '../lib/fuel';
import type { View } from '../App';
import { CarVisual } from '../components/CarVisual';
import { formatPlate } from '../lib/registry';
import { daysBetween } from '../lib/fuel';
import { today } from '../lib/store';
import type { Car } from '../lib/types';
import type { FuelAnalysis } from '../lib/fuel';

function CarHero({ car, a, go }: { car: Car; a: FuelAnalysis | null; go: (v: View) => void }) {
  const s = useSettings();
  const now = today();
  const lifetimeKm = car.acquiredOdometer != null && a ? a.currentOdometer - car.acquiredOdometer : null;
  const untracked = car.acquiredOdometer != null ? car.initialOdometer - car.acquiredOdometer : null;
  const years = car.acquiredDate ? daysBetween(car.acquiredDate, now) / 365.25 : null;
  const realV = consValue(a?.avgRate ?? null, s);
  const offV = consValue(car.officialRate ?? null, s);
  const vsOfficial = realV != null && offV ? ((realV - offV) / offV) * 100 : null;
  const lic = car.registry?.licenseValidUntil;
  const licDays = lic ? daysBetween(now, lic) : null;
  return (
    <Card className="fade-in">
      <div className="car-hero">
        <div style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            {car.plate && <span className="lic-pill"><i />{formatPlate(car.plate)}</span>}
            {car.trim && <span className="badge neutral">{car.trim}</span>}
            {car.variant && <span className="badge neutral">{car.variant}</span>}
            <span className="badge neutral">{car.ownership === 'owned' ? 'Owned' : car.ownership === 'rental' ? 'Rental' : 'Leased'}</span>
          </div>
          <div className="kv" style={{ marginTop: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
            <div>
              <div className="k">Real vs official · {consUnit(s)}</div>
              <div className="v" style={{ fontSize: 18 }}>{cons(a?.avgRate ?? null, s)} <span className="faint xs">/ {cons(car.officialRate ?? null, s)}</span></div>
              <div className="s">{vsOfficial != null ? <Delta value={vsOfficial} goodWhenUp={consHigherIsBetter(s)} /> : car.officialRate ? 'needs 2 full fills' : 'official unknown'}</div>
            </div>
            <div>
              <div className="k">{lifetimeKm != null ? 'Driven since you got it' : 'Logged distance'}</div>
              <div className="v" style={{ fontSize: 18 }}>{num(lifetimeKm ?? a?.totalKm ?? 0)}<span className="faint xs"> km</span></div>
              <div className="s">
                {years && lifetimeKm != null ? `${num(lifetimeKm / Math.max(years, 0.1))} km / year` : ''}
                {untracked && untracked > 0 ? ` · ${num(untracked)} before logging` : ''}
              </div>
            </div>
            <div>
              <div className="k">Tank</div>
              <div className="v" style={{ fontSize: 18 }}>{car.tankLiters}<span className="faint xs"> L</span></div>
              <div className="s">{car.fuelType}{car.registry?.engineCc ? ` · ${num(car.registry.engineCc)} cc` : ''}{car.registry?.hp ? ` · ${car.registry.hp} hp` : ''}</div>
            </div>
            {lic && (
              <div style={{ cursor: 'pointer' }} onClick={() => go('expenses')}>
                <div className="k">Test & license</div>
                <div className="v" style={{ fontSize: 18, color: licDays! < 0 ? 'var(--bad)' : licDays! <= 45 ? 'var(--warn)' : undefined }}>{fmtDate(lic)}</div>
                <div className="s">{licDays! < 0 ? 'expired' : `${licDays} days left`}</div>
              </div>
            )}
          </div>
        </div>
        <CarVisual car={car} height={150} />
      </div>
    </Card>
  );
}

export function Dashboard({ onAdd, go }: { onAdd: () => void; go: (v: View) => void }) {
  const { car, analysis: a } = useAnalysis();
  const s = useSettings();
  const monthly = useMemo(() => (a ? monthlyBuckets(a) : []), [a]);
  if (!car || !a) return null;

  if (!a.fills.length) {
    return (
      <div className="stack" style={{ gap: 16 }}>
      <CarHero car={car} a={null} go={go} />
      <Card className="fade-in">
        <Empty
          icon={<Fuel size={28} />}
          title="Log your first fill-up"
          text="Add each refuel with price, liters and km since the last one. CarGuy turns it into exact consumption, costs, range and service reminders."
          action={
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <button className="btn grad lg" onClick={onAdd}><Plus size={18} /> Log fill-up</button>
              <button
                className="btn lg"
                onClick={() => {
                  const demo = demoFills(car);
                  actions.importFills(car.id, demo);
                  const odo = car.initialOdometer + demo.reduce((x, f) => x + f.km, 0);
                  car.maintenance.forEach((m) => actions.saveMaintenance(car.id, { ...m, lastResetOdometer: Math.max(0, odo - Math.round(m.intervalKm * 0.82)) }));
                  if (car.sheet?.url) markAllPending(car.id);
                  toast('Loaded 2 years of demo data', 'info');
                }}
              >
                Try with demo data
              </button>
            </div>
          }
        />
      </Card>
      </div>
    );
  }

  const now = new Date();
  const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevKey = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;
  const cur = monthly.find((b) => b.key === curKey);
  const prev = monthly.find((b) => b.key === prevKey);
  const pct = (x?: number | null, y?: number | null) => (x != null && y ? ((x - y) / y) * 100 : null);

  const segTrend = a.validSegments.slice(-24).map((sg) => ({ label: fmtDate(sg.endDate, { day: 'numeric', month: 'short' }), value: consValue(sg.rate, s) }));
  const last12 = monthly.slice(-12);
  const months12 = Math.max(1, last12.length);
  const sum12 = (k: 'cost' | 'km') => last12.reduce((x, b) => x + b[k], 0);
  const spark = (m: 'cost' | 'km' | 'stops') => last12.map((b) => ({ label: b.label, value: metricValue(b, m) }));

  const recentV = consValue(a.recentRate, s);
  const avgV = consValue(a.avgRate, s);
  const recentDelta = recentV != null && avgV ? ((recentV - avgV) / avgV) * 100 : null;
  const levelPct = a.estimatedLevel / car.tankLiters;
  const lastFill = a.fills[a.fills.length - 1];
  const svc = car.maintenance[0];
  const st = svc ? maintenanceStatus(svc, a, car) : null;
  const alerts = car.maintenance.map((m) => ({ m, st: maintenanceStatus(m, a, car) })).filter((x) => x.st.state !== 'ok');
  const lastFlags = lastFill.flags.filter((f) => ['possibleMissedFill', 'overCapacity', 'outlier'].includes(f));
  const unsynced = getState().fills.filter((f) => f.carId === car.id && f.sync !== 'synced').length;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CarHero car={car} a={a} go={go} />
      {alerts.map(({ m, st }) => (
        <Callout key={m.id} tone={st.state === 'soon' ? 'warn' : 'bad'}>
          <b>{m.name}</b>{' '}
          {st.remainingKm < 0
            ? `is overdue by ${num(-st.remainingKm)} km.`
            : `due in ${num(st.remainingKm)} km${st.predictedDate ? ` (≈ ${fmtDate(st.predictedDate)})` : ''}.`}{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); go('maintenance'); }}>Open maintenance →</a>
        </Callout>
      ))}
      {lastFlags.map((f) => (
        <Callout key={f} tone="warn">
          <b>Last fill · {FLAG_INFO[f].label}.</b> {FLAG_INFO[f].text}
        </Callout>
      ))}
      {car.sheet?.url && unsynced > 0 && (
        <Callout tone="info">
          {unsynced} fill-up{unsynced > 1 ? 's are' : ' is'} waiting to sync with Google Sheets.{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); go('sync'); }}>Sync now →</a>
        </Callout>
      )}

      <div className="grid g-hero">
        <Card className="glow fade-in">
          <div className="spread" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
                <div className="stat-label"><Activity size={14} /> Real consumption</div>
                <ConsUnitToggle />
              </div>
              <div className="row" style={{ alignItems: 'baseline', marginTop: 14, gap: 10 }}>
                <span className="hero-num grad-text">{cons(a.avgRate, s)}</span>
                <span className="muted" style={{ fontWeight: 600 }}>{consUnit(s)}</span>
              </div>
              <div className="stat-sub" style={{ marginTop: 12 }}>
                {a.avgRate == null ? (
                  <span>Needs two full fills to measure</span>
                ) : (
                  <>
                    <span>Last 3 intervals {cons(a.recentRate, s)}</span>
                    <Delta value={recentDelta} goodWhenUp={consHigherIsBetter(s)} />
                  </>
                )}
              </div>
            </div>
            <div className="kv mobile-hide" style={{ gridTemplateColumns: 'repeat(3, auto)', minWidth: 300 }}>
              <div><div className="k">Median</div><div className="v" style={{ fontSize: 18 }}>{cons(a.medianRate, s)}</div></div>
              <div><div className="k">Best</div><div className="v" style={{ fontSize: 18 }}>{cons(a.bestRate, s)}</div></div>
              <div><div className="k">Worst</div><div className="v" style={{ fontSize: 18 }}>{cons(a.worstRate, s)}</div></div>
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <Trend id="consTrend" data={segTrend} fmt={(v) => num(v, 1)} height={190} refLine={consValue(a.avgRate, s)} />
          </div>
          <div className="xs faint">Each point is one full-to-full interval — partial fills are merged, outliers excluded.</div>
        </Card>

        <Card className="fade-in">
          <div className="stat-label"><Fuel size={14} /> Tank & range</div>
          <div className="row" style={{ alignItems: 'baseline', gap: 8, marginTop: 14 }}>
            <span className="hero-num" style={{ fontSize: 52 }}>{num(a.estimatedRange)}</span>
            <span className="muted" style={{ fontWeight: 600 }}>km range</span>
          </div>
          <div className="stat-sub">after last fill · {fmtDate(lastFill.date)}{a.refRateIsDefault && ' · estimated'}</div>
          <div style={{ marginTop: 22 }}>
            <div className="spread small" style={{ marginBottom: 8 }}>
              <span className="muted">Estimated fuel</span>
              <b className="tnum">{num(a.estimatedLevel, 1)} / {car.tankLiters} L</b>
            </div>
            <div className="tank"><div style={{ width: `${Math.max(3, levelPct * 100)}%` }} /></div>
            <div className="tank-ticks"><span>E</span><span>¼</span><span>½</span><span>¾</span><span>F</span></div>
          </div>
          <div className="kv" style={{ marginTop: 22, gridTemplateColumns: '1fr 1fr' }}>
            <div><div className="k">Odometer</div><div className="v" style={{ fontSize: 18 }}>{num(a.currentOdometer)}<span className="faint xs"> km</span></div></div>
            <div><div className="k">Cost / km</div><div className="v" style={{ fontSize: 18 }}>{money(a.costPerKm, s, 2)}</div></div>
          </div>
        </Card>
      </div>

      <div className="grid g-4">
        <Stat
          icon={<Receipt size={14} />}
          label="Spent this month"
          value={money(cur?.cost ?? 0, s)}
          sub={<><Delta value={pct(cur?.cost, prev?.cost)} goodWhenUp={false} /> <span>vs {money(prev?.cost ?? 0, s)} last month</span></>}
        />
        <Stat
          icon={<Route size={14} />}
          label="Driven this month"
          value={num(cur?.km ?? 0)}
          unit="km"
          sub={<><Delta value={pct(cur?.km, prev?.km)} goodWhenUp={null} /> <span>vs {num(prev?.km ?? 0)} km</span></>}
        />
        <Stat
          icon={<MapPin size={14} />}
          label="Fuel stops this month"
          value={cur?.stops ?? 0}
          sub={<span>{prev?.stops ?? 0} last month · {num(a.totalLiters / Math.max(1, a.fills.length), 1)} L avg fill</span>}
        />
        <Stat
          icon={<Gauge size={14} />}
          label="Avg price / L"
          value={money(a.avgPricePerLiter, s, 2)}
          sub={<span>Last paid {money(lastFill.pricePerLiter, s, 2)}</span>}
        />
      </div>

      <div className="grid g-3">
        <Card className="fade-in">
          <div className="stat-label"><Receipt size={14} /> Avg monthly fuel spend</div>
          <div className="stat-value">{money(sum12('cost') / months12, s)}</div>
          <div className="stat-sub">{money(sum12('cost'), s)} over the last {months12} month{months12 > 1 ? 's' : ''}</div>
          <Spark id="sp1" data={spark('cost')} />
        </Card>
        <Card className="fade-in">
          <div className="stat-label"><Route size={14} /> Avg monthly km</div>
          <div className="stat-value">{num(sum12('km') / months12)}<span className="unit">km</span></div>
          <div className="stat-sub">{num(sum12('km'))} km over the last {months12} month{months12 > 1 ? 's' : ''}</div>
          <Spark id="sp2" data={spark('km')} color="var(--chart-line)" />
        </Card>
        <Card className="fade-in" style={{ cursor: 'pointer' }} onClick={() => go('maintenance')}>
          <div className="spread" style={{ alignItems: 'center' }}>
            <div>
              <div className="stat-label"><Wrench size={14} /> {svc?.name ?? 'Service'}</div>
              {st ? (
                <>
                  <div className="stat-value" style={{ color: st.state === 'ok' ? undefined : st.state === 'soon' ? 'var(--warn)' : 'var(--bad)' }}>
                    {num(Math.abs(st.remainingKm))}<span className="unit">km {st.remainingKm < 0 ? 'overdue' : 'left'}</span>
                  </div>
                  <div className="stat-sub"><CalendarDays size={13} /> {st.predictedDate ? `≈ ${fmtDate(st.predictedDate)}` : 'Not enough data'}</div>
                </>
              ) : (
                <div className="stat-sub">No service interval set</div>
              )}
            </div>
            {st && (
              <Ring value={st.progress} size={92} stroke={9} color={st.state === 'ok' ? undefined : st.state === 'soon' ? 'var(--warn)' : 'var(--bad)'}>
                <b className="tnum" style={{ fontSize: 16 }}>{Math.min(999, Math.round(st.progress * 100))}%</b>
              </Ring>
            )}
          </div>
        </Card>
      </div>

      <Card className="flush fade-in">
        <div className="spread" style={{ padding: '18px 20px' }}>
          <div className="h2">Recent fill-ups</div>
          <button className="btn sm ghost" onClick={() => go('log')}>View all</button>
        </div>
        <div className="list">
          {a.fills.slice(-5).reverse().map((f) => (
            <div key={f.id} className="list-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12 }}>
              <div className="row" style={{ minWidth: 0 }}>
                <div className="car-avatar" style={{ background: 'var(--surface-2)', color: 'var(--ink)', width: 40, height: 40, flex: 'none' }}>
                  <Fuel size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap' }}>{fmtDate(f.date)}</div>
                  <div className="xs faint" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {num(f.km)} km · {num(f.liters, 1)} L{f.station ? ` · ${f.station}` : ''}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="cell-num">{money(f.totalPrice, s, 2)}</div>
                <div className="xs faint" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {f.rate != null ? `${cons(f.rate, s)} ${consUnit(s)}` : f.fullTank ? FLAG_INFO[f.flags.includes('outlier') ? 'outlier' : 'baseline'].label : 'Partial'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
