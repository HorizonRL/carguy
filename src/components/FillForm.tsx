import { useMemo, useState } from 'react';
import { Check, Droplets, Trash2 } from 'lucide-react';
import { Callout, Field, Modal, Switch } from './ui';
import { actions, toast, today, uid, useStore } from '../lib/store';
import { FLAG_INFO, previewFill } from '../lib/fuel';
import { cons, consUnit, currencySymbol, money, num } from '../lib/format';
import type { Car, FillUp } from '../lib/types';

const toNum = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return isFinite(n) ? n : 0;
};

export function FillForm({ car, fill, onClose }: { car: Car; fill?: FillUp; onClose: () => void }) {
  const fills = useStore((s) => s.fills);
  const settings = useStore((s) => s.settings);
  const [date, setDate] = useState(fill?.date ?? today());
  const [priceMode, setPriceMode] = useState<'total' | 'ppl'>('total');
  const [price, setPrice] = useState(fill ? String(fill.totalPrice) : '');
  const [km, setKm] = useState(fill ? String(fill.km) : '');
  const [distMode, setDistMode] = useState<'trip' | 'odo'>(fill?.odometer ? 'odo' : 'trip');
  const [odoReading, setOdoReading] = useState(fill?.odometer ? String(fill.odometer) : '');
  const [liters, setLiters] = useState(fill ? String(fill.liters) : '');
  const [fullTank, setFullTank] = useState(fill?.fullTank ?? true);
  const [missed, setMissed] = useState(fill?.missedPrevious ?? false);
  const [station, setStation] = useState(fill?.station ?? '');
  const [note, setNote] = useState(fill?.note ?? '');
  const [id] = useState(fill?.id ?? uid());

  const L = toNum(liters);
  const total = priceMode === 'total' ? toNum(price) : toNum(price) * L;
  const draft: FillUp = {
    id,
    carId: car.id,
    date,
    km: distMode === 'trip' ? Math.max(0, toNum(km)) : 0,
    odometer: distMode === 'odo' && toNum(odoReading) > 0 ? Math.round(toNum(odoReading)) : undefined,
    liters: L,
    totalPrice: Math.round(total * 100) / 100,
    fullTank,
    missedPrevious: missed,
    station: station.trim() || undefined,
    note: note.trim() || undefined,
    createdAt: fill?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    sync: 'pending',
  };
  const valid = L > 0 && total > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const pv = L > 0 ? previewFill(car, fills, draft) : null;

  const stations = useMemo(
    () => [...new Set(fills.filter((f) => f.carId === car.id && f.station).map((f) => f.station!))].slice(0, 20),
    [fills, car.id],
  );

  const save = () => {
    if (!valid) return;
    // store the derived trip distance too, so the sheet always has km
    actions.saveFill(distMode === 'odo' && p ? { ...draft, km: Math.round(p.km * 10) / 10 } : draft);
    toast(fill ? 'Fill-up updated' : `Logged ${num(L, 1)} L — ${money(draft.totalPrice, settings, 2)}`);
    onClose();
  };

  const p = pv?.fill;
  const consText = p?.rate != null ? cons(p.rate, settings) : null;
  const sym = currencySymbol(settings);

  return (
    <Modal
      title={fill ? 'Edit fill-up' : 'New fill-up'}
      onClose={onClose}
      footer={
        <>
          {fill && (
            <button
              className="btn ghost danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                if (confirm('Delete this fill-up?')) {
                  actions.deleteFill(fill.id);
                  toast('Fill-up deleted', 'info');
                  onClose();
                }
              }}
            >
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!valid} onClick={save}>
            <Check size={16} /> {fill ? 'Save' : 'Log fill-up'}
          </button>
        </>
      }
    >
      <div className="grid g-2">
        <Field
          label={
            <span className="row" style={{ justifyContent: 'space-between' }}>
              {priceMode === 'total' ? 'Total paid' : 'Price per liter'}
              <span className="seg" style={{ padding: 2 }}>
                {(['total', 'ppl'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={priceMode === m ? 'on' : ''}
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => {
                      if (m !== priceMode && toNum(price) > 0 && L > 0)
                        setPrice(m === 'ppl' ? (toNum(price) / L).toFixed(3) : (toNum(price) * L).toFixed(2));
                      setPriceMode(m);
                    }}
                  >
                    {m === 'total' ? 'Total' : 'Per liter'}
                  </button>
                ))}
              </span>
            </span>
          }
        >
          <div className="input-affix">
            <input className="input big" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" autoFocus />
            <span className="affix">{priceMode === 'total' ? sym : `${sym}/L`}</span>
          </div>
        </Field>
        <Field label="Liters fueled" hint={`Tank holds ${car.tankLiters} L`}>
          <div className="input-affix">
            <input className="input big" inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value)} placeholder="0.0" />
            <span className="affix">L</span>
          </div>
        </Field>
        <Field
          label={
            <span className="row" style={{ justifyContent: 'space-between' }}>
              {distMode === 'trip' ? 'Km since last refuel' : 'Odometer reading'}
              <span className="seg" style={{ padding: 2 }}>
                <button type="button" className={distMode === 'trip' ? 'on' : ''} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setDistMode('trip')}>Trip</button>
                <button type="button" className={distMode === 'odo' ? 'on' : ''} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setDistMode('odo')}>Odometer</button>
              </span>
            </span>
          }
          hint={distMode === 'trip' ? 'Trip meter reading' : p ? `= ${num(p.km, 1)} km since the previous fill` : 'Total km on the dashboard'}
        >
          <div className="input-affix">
            {distMode === 'trip' ? (
              <input className="input" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="0" />
            ) : (
              <input className="input" inputMode="numeric" value={odoReading} onChange={(e) => setOdoReading(e.target.value.replace(/[^\d]/g, ''))} placeholder="e.g. 48250" />
            )}
            <span className="affix">km</span>
          </div>
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <div className="grid g-2">
        <Switch on={fullTank} onChange={setFullTank} title="Filled to full" desc="Pump clicked off — enables exact consumption" />
        <Switch on={missed} onChange={setMissed} title="I missed logging a refuel" desc="Skip this interval in consumption" />
      </div>

      {p && (
        <div className="preview fade-in">
          <div className="row" style={{ marginBottom: 12, gap: 8 }}>
            <Droplets size={16} color="var(--accent-2)" />
            <span className="small" style={{ fontWeight: 650 }}>Live calculation</span>
          </div>
          <div className="preview-grid">
            <div>
              <div className="k">Price / L</div>
              <div className="v">{money(p.pricePerLiter, settings, 2)}</div>
            </div>
            <div>
              <div className="k">Consumption</div>
              <div className="v">
                {consText ?? <span className="faint" style={{ fontSize: 13, fontWeight: 600 }}>after next full</span>}
                {consText && <span className="faint" style={{ fontSize: 12, fontWeight: 500 }}> {consUnit(settings)}</span>}
              </div>
            </div>
            <div>
              <div className="k">Tank filled</div>
              <div className="v">{num(p.tankPct * 100, 0)}%</div>
            </div>
            <div>
              <div className="k">{fullTank ? 'Was left in tank' : 'Est. in tank now'}</div>
              <div className="v">{num(fullTank ? p.levelBefore : p.levelAfter, 1)} L</div>
            </div>
          </div>
          {p.costPerKm != null && (
            <div className="small muted" style={{ marginTop: 12 }}>
              Cost per km on this interval: <b style={{ color: 'var(--ink)' }}>{money(p.costPerKm, settings, 3)}</b> · Odometer ≈{' '}
              <b style={{ color: 'var(--ink)' }}>{num(p.odometer)} km</b>
            </div>
          )}
        </div>
      )}

      {p &&
        p.flags
          .filter((f) => ['overCapacity', 'possibleMissedFill', 'outlier', 'nearEmpty'].includes(f))
          .map((f) => (
            <Callout key={f} tone={FLAG_INFO[f].tone === 'bad' ? 'bad' : 'warn'}>
              <b>{FLAG_INFO[f].label}.</b> {FLAG_INFO[f].text}
            </Callout>
          ))}

      <div className="grid g-2">
        <Field label="Station (optional)">
          <input className="input" list="stations" value={station} onChange={(e) => setStation(e.target.value)} placeholder="Where?" />
          <datalist id="stations">{stations.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Note (optional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Road trip, premium fuel…" />
        </Field>
      </div>
    </Modal>
  );
}
