import { useMemo, useState } from 'react';
import { CloudOff, Download, FileUp, Fuel, Pencil, Plus } from 'lucide-react';
import { ImportModal } from '../components/ImportModal';
import { Card, ConsUnitToggle, Empty, Segmented } from '../components/ui';
import { useAnalysis, useSettings } from '../lib/hooks';
import { cons, consUnit, fmtDate, money, num } from '../lib/format';
import { FLAG_INFO, type ComputedFill } from '../lib/fuel';

export function Log({ onAdd, onEdit }: { onAdd: () => void; onEdit: (f: ComputedFill) => void }) {
  const { car, analysis: a } = useAnalysis();
  const s = useSettings();
  const years = useMemo(() => [...new Set((a?.fills ?? []).map((f) => +f.date.slice(0, 4)))].reverse(), [a]);
  const [year, setYear] = useState<number | 'all'>('all');
  const [importing, setImporting] = useState(false);
  if (!car || !a) return null;
  const rows = a.fills.filter((f) => year === 'all' || +f.date.slice(0, 4) === year).reverse();

  const exportCsv = () => {
    const head = ['Date', 'Km Since Last', 'Liters', 'Total Price', 'Price / L', 'Full Tank', 'Missed Previous', 'Odometer', 'L/100km', 'Station', 'Note'];
    const lines = a.fills.map((f) =>
      [f.date, f.km, f.liters, f.totalPrice, f.pricePerLiter.toFixed(3), f.fullTank, f.missedPrevious, Math.round(f.odometer), f.rate?.toFixed(2) ?? '', f.station ?? '', (f.note ?? '').replace(/[",\n]/g, ' ')].join(','),
    );
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    el.download = `${car.vendor}-${car.model}-${car.year}-fuel.csv`.replace(/\s+/g, '_');
    el.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stack">
      <div className="spread wrap" style={{ flexWrap: 'wrap' }}>
        <Segmented<number | 'all'>
          value={year}
          onChange={setYear}
          options={[{ value: 'all', label: 'All' }, ...years.map((y) => ({ value: y, label: String(y) }))]}
        />
        <div className="row wrap">
          <ConsUnitToggle />
          <button className="btn sm" onClick={() => setImporting(true)}><FileUp size={15} /> Import</button>
          <button className="btn sm" onClick={exportCsv} disabled={!a.fills.length}><Download size={15} /> CSV</button>
          <button className="btn sm primary mobile-hide" onClick={onAdd}><Plus size={15} /> Fill-up</button>
        </div>
      </div>

      <Card className="flush fade-in">
        {!rows.length ? (
          <Empty icon={<Fuel size={28} />} title="No fill-ups yet" text="Your refuel log will appear here." />
        ) : (
          <div className="list">
            <div className="list-row list-head log-grid">
              <div>Date</div>
              <div>Distance</div>
              <div className="hide-sm">Liters</div>
              <div>Paid</div>
              <div className="hide-sm hide-md">Price / L</div>
              <div>{consUnit(s)}</div>
              <div className="hide-sm hide-md">Status</div>
              <div className="hide-sm" />
            </div>
            {rows.map((f) => (
              <div key={f.id} className="list-row log-grid" onClick={() => onEdit(f)} style={{ cursor: 'pointer' }}>
                <div className="date-chip">
                  <b>{fmtDate(f.date, { day: 'numeric', month: 'short' })}</b>
                  <span>{f.date.slice(0, 4)}</span>
                </div>
                <div className="cell-num">
                  {num(f.km)}<small>km</small>
                  <div className="xs faint" style={{ fontWeight: 500 }}>
                    <span className="sm-only">{num(f.liters, 1)} L</span>
                    <span className="hide-sm">odo {num(f.odometer)}</span>
                  </div>
                </div>
                <div className="cell-num hide-sm">
                  {num(f.liters, 2)}<small>L</small>
                  <div className="xs faint" style={{ fontWeight: 500 }}>{num(f.tankPct * 100)}% of tank</div>
                </div>
                <div className="cell-num">{money(f.totalPrice, s, 2)}</div>
                <div className="cell-num hide-sm hide-md">{money(f.pricePerLiter, s, 3)}</div>
                <div className="cell-num">
                  {f.rate != null ? cons(f.rate, s) : <span className="faint">—</span>}
                  {/* phones have no Status column: surface warnings here */}
                  {f.flags.some((x) => FLAG_INFO[x].tone !== 'info') && (
                    <div className="sm-only xs" style={{ color: 'var(--warn)', fontWeight: 600 }}>
                      {FLAG_INFO[f.flags.find((x) => FLAG_INFO[x].tone !== 'info')!].label}
                    </div>
                  )}
                  {!f.fullTank && <div className="sm-only xs faint" style={{ fontWeight: 500 }}>Partial</div>}
                </div>
                <div className="row wrap hide-sm hide-md" style={{ gap: 5 }}>
                  {f.fullTank && !f.flags.length && <span className="badge ok">Full</span>}
                  {f.flags
                    .filter((x) => x !== 'zeroKm' || f.index > 0)
                    .map((x) => (
                      <span key={x} className={`badge ${FLAG_INFO[x].tone === 'info' ? 'neutral' : FLAG_INFO[x].tone}`} title={FLAG_INFO[x].text}>
                        {FLAG_INFO[x].label}
                      </span>
                    ))}
                  {car.sheet?.url && f.sync !== 'synced' && (
                    <span className={`badge ${f.sync === 'error' ? 'bad' : 'info'}`} title="Not yet in Google Sheets">
                      <CloudOff size={11} /> {f.sync === 'error' ? 'Sync failed' : 'Pending'}
                    </span>
                  )}
                </div>
                <button className="btn ghost sm icon hide-sm" aria-label="Edit"><Pencil size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </Card>
      {importing && <ImportModal car={car} onClose={() => setImporting(false)} />}
      <div className="xs faint" style={{ padding: '0 4px', lineHeight: 1.6 }}>
        Consumption is measured full-to-full: partial fills are merged into the next full fill, “missed log” intervals are
        skipped, and outliers (wildly off your norm, or more liters than the {car.tankLiters} L tank) are excluded from averages.
      </div>
    </div>
  );
}
