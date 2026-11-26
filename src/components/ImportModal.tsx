import { useRef, useState } from 'react';
import { FileUp, Link2, Loader2, Upload } from 'lucide-react';
import { Callout, Field, Modal, Segmented } from './ui';
import { buildImport, fetchGoogleSheetCsv, parseCsv, type DateFormat, type ImportResult } from '../lib/importer';
import { actions, getState, pushPending, toast, useStore } from '../lib/store';
import { fmtDate, money, num } from '../lib/format';
import type { Car } from '../lib/types';

const FIELD_LABEL: Record<string, string> = {
  date: 'Date', timestamp: 'Timestamp (date fallback)', km: 'Km since last', liters: 'Liters', totalPrice: 'Total price',
  pricePerLiter: 'Price / L', odometer: 'Odometer', fullTank: 'Full tank', station: 'Station', note: 'Note',
};

export function ImportModal({ car, onClose }: { car: Car; onClose: () => void }) {
  const s = useStore((x) => x.settings);
  const [src, setSrc] = useState<'sheet' | 'file'>('sheet');
  const [link, setLink] = useState('');
  const [rows, setRows] = useState<string[][] | null>(null);
  const [fmt, setFmt] = useState<DateFormat | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const fileRef = useRef<HTMLInputElement>(null);

  const existing = getState().fills.filter((f) => f.carId === car.id);
  const result: ImportResult | null = rows
    ? buildImport(rows, { carId: car.id, tankLiters: car.tankLiters, dateFormat: fmt ?? undefined, existing: mode === 'append' ? existing : [] })
    : null;

  const load = async (text: string) => {
    const r = parseCsv(text);
    if (r.length < 2) throw new Error('No rows found');
    setRows(r);
    setFmt(null);
  };

  const fetchSheet = async () => {
    setBusy(true);
    setErr(null);
    try {
      await load(await fetchGoogleSheetCsv(link));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (!result?.fills.length) return;
    if (mode === 'replace') actions.importFills(car.id, result.fills);
    else actions.addFills(result.fills);
    toast(`Imported ${result.fills.length} fill-ups`);
    onClose();
    if (car.sheet?.url) {
      try {
        await pushPending(car.id);
        toast('Uploaded to your Google Sheet');
      } catch {
        /* toast shown by pushPending */
      }
    }
  };

  const total = result?.fills.reduce((a, f) => a + f.totalPrice, 0) ?? 0;
  const span = result?.fills.length ? [...result.fills].sort((a, b) => (a.date < b.date ? -1 : 1)) : [];

  return (
    <Modal
      wide
      title="Import fill-ups"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!result?.fills.length} onClick={run}>
            <Upload size={16} /> Import {result?.fills.length ?? ''} fill-ups{car.sheet?.url ? ' & upload' : ''}
          </button>
        </>
      }
    >
      <Segmented value={src} onChange={setSrc} options={[{ value: 'sheet', label: 'Google Sheet link' }, { value: 'file', label: 'CSV file' }]} />
      {src === 'sheet' ? (
        <Field label="Public sheet link" hint="E.g. your Google Form responses sheet — shared as “Anyone with the link can view”">
          <div className="row" style={{ gap: 8 }}>
            <input className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
            <button className="btn" onClick={fetchSheet} disabled={!link || busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Link2 size={16} />} Read
            </button>
          </div>
        </Field>
      ) : (
        <>
          <button className="btn" onClick={() => fileRef.current?.click()}><FileUp size={16} /> Choose CSV file</button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                try { await load(await f.text()); } catch (x: any) { setErr(x.message); }
              }
              e.target.value = '';
            }}
          />
        </>
      )}
      {err && <Callout tone="bad">{err}</Callout>}

      {result && (
        <>
          <div className="kv">
            <div><div className="k">Fill-ups found</div><div className="v">{result.fills.length}</div><div className="s">{span.length ? `${fmtDate(span[0].date)} → ${fmtDate(span[span.length - 1].date)}` : ''}</div></div>
            <div><div className="k">Total spent</div><div className="v">{money(total, s)}</div></div>
            <div><div className="k">Distance</div><div className="v">{num(result.fills.reduce((a, f) => a + f.km, 0))} km</div></div>
          </div>
          <div className="small muted">
            Columns:{' '}
            {Object.entries(result.columns).map(([f, i]) => (
              <span key={f} className="badge neutral" style={{ marginRight: 6 }}>{result.header[i!]} → {FIELD_LABEL[f]}</span>
            ))}
          </div>
          <div className="grid g-2">
            <Field label="Date format">
              <Segmented<DateFormat> value={result.dateFormat} onChange={setFmt} options={[{ value: 'dmy', label: 'DD/MM/YYYY' }, { value: 'mdy', label: 'MM/DD/YYYY' }, { value: 'ymd', label: 'YYYY-MM-DD' }]} />
            </Field>
            <Field label="Existing log">
              <Segmented value={mode} onChange={setMode} options={[{ value: 'append', label: `Add to it (${existing.length})` }, { value: 'replace', label: 'Replace it' }]} />
            </Field>
          </div>
          {result.fixes.length > 0 && (
            <Callout tone="warn">
              <b>Auto-fixed:</b>
              {result.fixes.map((f) => <div key={f}>• {f}</div>)}
            </Callout>
          )}
          {result.skipped.length > 0 && (
            <Callout tone="info">
              <b>Skipped {result.skipped.length}:</b>
              {result.skipped.slice(0, 6).map((f) => <div key={f}>• {f}</div>)}
            </Callout>
          )}
          <div className="xs faint">All imported fills are assumed filled to full — you can mark partial ones in the log afterwards.</div>
        </>
      )}
    </Modal>
  );
}
