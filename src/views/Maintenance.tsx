import { useState } from 'react';
import { BellRing, CalendarDays, History, Pencil, Plus, RotateCcw, Trash2, Wrench } from 'lucide-react';
import { Callout, Card, Field, Modal, Ring } from '../components/ui';
import { useAnalysis } from '../lib/hooks';
import { fmtDate, num } from '../lib/format';
import { kmPerDay, maintenanceStatus } from '../lib/maintenance';
import { actions, today, toast, uid } from '../lib/store';
import type { MaintenanceItem } from '../lib/types';

const PRESETS = [
  { name: 'Periodic service', intervalKm: 15000 },
  { name: 'Oil & filter', intervalKm: 10000 },
  { name: 'Tire rotation', intervalKm: 10000 },
  { name: 'Brake pads', intervalKm: 40000 },
  { name: 'Timing belt', intervalKm: 90000 },
  { name: 'Air filter', intervalKm: 20000 },
];

const stateColor = { ok: undefined, soon: 'var(--warn)', due: 'var(--bad)', overdue: 'var(--bad)' } as const;
const stateLabel = { ok: 'On track', soon: 'Coming up', due: 'Due now', overdue: 'Overdue' } as const;
const stateBadge = { ok: 'ok', soon: 'warn', due: 'bad', overdue: 'bad' } as const;

export function Maintenance() {
  const { car, analysis: a } = useAnalysis();
  const [editing, setEditing] = useState<MaintenanceItem | 'new' | null>(null);
  const [resetting, setResetting] = useState<MaintenanceItem | null>(null);
  if (!car || !a) return null;
  const kpd = kmPerDay(a);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="spread wrap" style={{ flexWrap: 'wrap' }}>
        <div className="small muted">
          Odometer now <b className="tnum" style={{ color: 'var(--ink)' }}>{num(a.currentOdometer)} km</b>
          {kpd ? <> · you drive ≈ <b style={{ color: 'var(--ink)' }}>{num(kpd * 30)} km / month</b></> : null}
        </div>
        <button className="btn sm primary" onClick={() => setEditing('new')}><Plus size={15} /> Add reminder</button>
      </div>

      {!car.maintenance.length && (
        <Card><Callout>No reminders yet. Add one to get notified before the next treatment.</Callout></Card>
      )}

      <div className="grid g-2">
        {car.maintenance.map((m) => {
          const st = maintenanceStatus(m, a, car);
          return (
            <Card key={m.id} className={`fade-in ${st.state !== 'ok' ? 'glow' : ''}`}>
              <div className="spread" style={{ alignItems: 'flex-start' }}>
                <div className="stack" style={{ gap: 10 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <Wrench size={16} color="var(--accent-1)" />
                    <span className="h2">{m.name}</span>
                  </div>
                  <span className={`badge ${stateBadge[st.state]}`} style={{ alignSelf: 'flex-start' }}>{stateLabel[st.state]}</span>
                  <div>
                    <div className="stat-value" style={{ color: stateColor[st.state], marginTop: 6 }}>
                      {num(Math.abs(st.remainingKm))}
                      <span className="unit">km {st.remainingKm < 0 ? 'overdue' : 'to go'}</span>
                    </div>
                    <div className="stat-sub">
                      <CalendarDays size={13} />
                      {st.predictedDate ? `Expected ≈ ${fmtDate(st.predictedDate)}${st.daysLeft != null ? ` (${st.daysLeft} days)` : ''}` : st.remainingKm < 0 ? 'Book it now' : 'Log more fills to predict a date'}
                    </div>
                    {st.timeDueDate && <div className="stat-sub">Time limit: {fmtDate(st.timeDueDate)}</div>}
                  </div>
                </div>
                <Ring value={st.progress} size={130} stroke={11} color={stateColor[st.state]}>
                  <div>
                    <div className="tnum" style={{ fontSize: 22, fontWeight: 750, letterSpacing: '-0.03em' }}>{num(st.drivenKm)}</div>
                    <div className="xs faint">of {num(m.intervalKm)} km</div>
                  </div>
                </Ring>
              </div>
              <div className="bar-track" style={{ marginTop: 18 }}>
                <div className="bar-fill" style={{ width: `${Math.min(100, st.progress * 100)}%`, background: stateColor[st.state] }} />
              </div>
              <div className="spread xs faint" style={{ marginTop: 8 }}>
                <span>Zeroed {fmtDate(m.lastResetDate)} at {num(m.lastResetOdometer)} km</span>
                <span className="row" style={{ gap: 4 }}><BellRing size={12} /> alert {num(m.alertBeforeKm)} km before</span>
              </div>
              <div className="row" style={{ marginTop: 16 }}>
                <button className="btn grad sm" onClick={() => setResetting(m)}><RotateCcw size={14} /> Done — zero counter</button>
                <button className="btn ghost sm icon" onClick={() => setEditing(m)} aria-label="Edit"><Pencil size={15} /></button>
              </div>
              {m.history.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div className="stat-label" style={{ marginBottom: 8 }}><History size={13} /> History</div>
                  <div className="stack" style={{ gap: 6 }}>
                    {m.history.slice(0, 4).map((h, i) => (
                      <div key={i} className="spread small"><span className="muted">{fmtDate(h.date)}</span><span className="tnum">{num(h.odometer)} km</span></div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {editing && <ItemForm item={editing === 'new' ? undefined : editing} carId={car.id} odometer={a.currentOdometer} onClose={() => setEditing(null)} />}
      {resetting && <ResetForm item={resetting} carId={car.id} odometer={a.currentOdometer} onClose={() => setResetting(null)} />}
    </div>
  );
}

function ResetForm({ item, carId, odometer, onClose }: { item: MaintenanceItem; carId: string; odometer: number; onClose: () => void }) {
  const [odo, setOdo] = useState(String(Math.round(odometer)));
  const [date, setDate] = useState(today());
  return (
    <Modal
      title={`Zero “${item.name}”`}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn primary"
            onClick={() => {
              actions.resetMaintenance(carId, item.id, +odo || odometer, date);
              toast(`${item.name} counter reset — next one in ${num(item.intervalKm)} km`);
              onClose();
            }}
          >
            <RotateCcw size={15} /> Zero counter
          </button>
        </>
      }
    >
      <Callout>The counter restarts from this odometer reading. The next {item.name.toLowerCase()} is expected after {num(item.intervalKm)} km.</Callout>
      <div className="grid g-2">
        <Field label="Odometer at treatment" hint="Pre-filled with the current estimate">
          <div className="input-affix">
            <input className="input" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value.replace(/\D/g, ''))} />
            <span className="affix">km</span>
          </div>
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function ItemForm({ item, carId, odometer, onClose }: { item?: MaintenanceItem; carId: string; odometer: number; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [interval, setIntervalKm] = useState(String(item?.intervalKm ?? 15000));
  const [alert, setAlert] = useState(String(item?.alertBeforeKm ?? 1500));
  const [months, setMonths] = useState(item?.intervalMonths ? String(item.intervalMonths) : '');
  const [last, setLast] = useState(String(Math.round(item?.lastResetOdometer ?? odometer)));
  const valid = name.trim() && +interval > 0;
  return (
    <Modal
      title={item ? 'Edit reminder' : 'New reminder'}
      onClose={onClose}
      footer={
        <>
          {item && (
            <button className="btn ghost danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Delete this reminder?')) { actions.deleteMaintenance(carId, item.id); onClose(); } }}>
              <Trash2 size={15} /> Delete
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn primary"
            disabled={!valid}
            onClick={() => {
              actions.saveMaintenance(carId, {
                id: item?.id ?? uid(),
                name: name.trim(),
                intervalKm: +interval,
                alertBeforeKm: Math.max(0, +alert || 0),
                intervalMonths: +months || undefined,
                lastResetOdometer: +last || 0,
                lastResetDate: item?.lastResetDate ?? today(),
                history: item?.history ?? [],
              });
              onClose();
            }}
          >
            Save
          </button>
        </>
      }
    >
      {!item && (
        <div className="row wrap" style={{ gap: 6 }}>
          {PRESETS.map((p) => (
            <button key={p.name} className="btn sm" onClick={() => { setName(p.name); setIntervalKm(String(p.intervalKm)); setAlert(String(Math.round(p.intervalKm * 0.1))); }}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Oil change" /></Field>
      <div className="grid g-2">
        <Field label="Every">
          <div className="input-affix"><input className="input" inputMode="numeric" value={interval} onChange={(e) => setIntervalKm(e.target.value.replace(/\D/g, ''))} /><span className="affix">km</span></div>
        </Field>
        <Field label="Warn me before">
          <div className="input-affix"><input className="input" inputMode="numeric" value={alert} onChange={(e) => setAlert(e.target.value.replace(/\D/g, ''))} /><span className="affix">km</span></div>
        </Field>
        <Field label="Or every (optional)" hint="Whichever comes first">
          <div className="input-affix"><input className="input" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} placeholder="12" /><span className="affix">months</span></div>
        </Field>
        <Field label="Last done at">
          <div className="input-affix"><input className="input" inputMode="numeric" value={last} onChange={(e) => setLast(e.target.value.replace(/\D/g, ''))} /><span className="affix">km</span></div>
        </Field>
      </div>
    </Modal>
  );
}
