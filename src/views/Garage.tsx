import { useMemo, useState } from 'react';
import { Cloud, CloudOff, Fuel, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../components/ui';
import { CarVisual } from '../components/CarVisual';
import { formatPlate } from '../lib/registry';
import { CarForm } from '../components/CarForm';
import { actions, toast, useStore } from '../lib/store';
import { analyzeFuel } from '../lib/fuel';
import { cons, consUnit, money, num } from '../lib/format';
import type { Car } from '../lib/types';

export function carInitials(c: Car) {
  return (c.vendor[0] ?? '') + (c.model[0] ?? '');
}

export function Garage() {
  const cars = useStore((s) => s.cars);
  const fills = useStore((s) => s.fills);
  const activeId = useStore((s) => s.activeCarId);
  const settings = useStore((s) => s.settings);
  const [edit, setEdit] = useState<Car | 'new' | null>(null);
  const stats = useMemo(() => new Map(cars.map((c) => [c.id, analyzeFuel(c, fills)])), [cars, fills]);

  return (
    <div className="stack">
      <div className="grid g-3">
        {cars.map((c) => {
          const a = stats.get(c.id)!;
          return (
            <Card key={c.id} className={`fade-in ${c.id === activeId ? 'glow' : ''}`} style={{ cursor: 'pointer' }} onClick={() => actions.setActiveCar(c.id)}>
              <div className="spread">
                <div className="row" style={{ gap: 12 }}>
                  <div>
                    <div className="h2">{c.nickname || `${c.vendor} ${c.model}`}</div>
                    <div className="small faint">{c.vendor} {c.model}{c.trim ? ` ${c.trim}` : ''} · {c.year}{c.plate ? ` · ${formatPlate(c.plate)}` : ''}</div>
                  </div>
                </div>
                {c.id === activeId && <span className="badge ok">Active</span>}
              </div>
              <div style={{ marginTop: 12 }}><CarVisual car={c} height={110} /></div>
              <div className="kv" style={{ marginTop: 14, gridTemplateColumns: '1fr 1fr' }}>
                <div><div className="k">{consUnit(settings)}</div><div className="v" style={{ fontSize: 18 }}>{cons(a.avgRate, settings)}</div></div>
                <div><div className="k">Odometer</div><div className="v" style={{ fontSize: 18 }}>{num(a.currentOdometer)}</div></div>
                <div><div className="k">Fill-ups</div><div className="v" style={{ fontSize: 18 }}>{a.fills.length}</div></div>
                <div><div className="k">Total spend</div><div className="v" style={{ fontSize: 18 }}>{money(a.totalCost, settings)}</div></div>
              </div>
              <div className="spread" style={{ marginTop: 14 }}>
                <span className="small faint row" style={{ gap: 6 }}>
                  <Fuel size={13} /> {c.tankLiters} L tank ·{' '}
                  {c.sheet?.url ? <><Cloud size={13} /> Sheet linked</> : <><CloudOff size={13} /> Local only</>}
                </span>
                <div className="row" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
                  <button className="btn ghost sm icon" aria-label="Edit car" onClick={() => setEdit(c)}><Pencil size={15} /></button>
                  <button
                    className="btn ghost sm icon danger"
                    aria-label="Delete car"
                    onClick={() => {
                      if (confirm(`Delete ${c.vendor} ${c.model} and its ${a.fills.length} local fill-ups? The Google Sheet is not touched.`)) {
                        actions.deleteCar(c.id);
                        toast('Car removed', 'info');
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
        <button className="card fade-in" onClick={() => setEdit('new')} style={{ display: 'grid', placeItems: 'center', minHeight: 240, borderStyle: 'dashed', color: 'var(--ink-2)' }}>
          <div className="stack" style={{ alignItems: 'center', gap: 10 }}>
            <div className="car-avatar" style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}><Plus size={18} /></div>
            <b>Add a car</b>
          </div>
        </button>
      </div>
      {edit && <CarForm car={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
