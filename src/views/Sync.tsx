import { useState } from 'react';
import { CheckCircle2, ClipboardCopy, CloudDownload, CloudUpload, ExternalLink, Link2, Loader2, RefreshCw, ShieldCheck, Unlink } from 'lucide-react';
import { Callout, Card, Field, Switch } from '../components/ui';
import { useActiveCar } from '../lib/hooks';
import { actions, fullSync, getState, markAllPending, toast, useStore, useSyncing } from '../lib/store';
import { sheets, type PingResult } from '../lib/sheets';
import { relTime } from '../lib/format';
import scriptCode from '../../apps-script/Code.gs?raw';

export function Sync() {
  const car = useActiveCar();
  const fills = useStore((s) => s.fills);
  const busy = useSyncing(car?.id ?? null);
  const [url, setUrl] = useState(car?.sheet?.url ?? '');
  const [tab, setTab] = useState(car?.sheet?.tab ?? (car ? `${car.vendor} ${car.model} ${car.year}` : ''));
  const [token, setToken] = useState(car?.sheet?.token ?? '');
  const [ping, setPing] = useState<PingResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!car) return null;

  const linked = !!car.sheet?.url;
  const pending = fills.filter((f) => f.carId === car.id && f.sync !== 'synced').length;
  const pendingDel = getState().pendingDeletes[car.id]?.length ?? 0;

  const test = async () => {
    setTesting(true);
    setErr(null);
    setPing(null);
    try {
      const r = await sheets.ping({ url, token });
      setPing(r);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setTesting(false);
    }
  };

  const link = async (mode: 'merge' | 'load') => {
    actions.saveCar({ ...car, sheet: { url: url.trim(), tab: tab.trim(), token: token.trim() || undefined, autoSync: car.sheet?.autoSync ?? true, spreadsheetName: ping?.spreadsheet } });
    if (mode === 'load') actions.importFills(car.id, []);
    else markAllPending(car.id);
    try {
      const n = await fullSync(car.id);
      toast(mode === 'load' ? `Loaded ${n} rows from “${tab}”` : `Linked — ${n} rows now in “${tab}”`);
    } catch (e: any) {
      toast(e.message, 'bad');
    }
  };

  const syncNow = async () => {
    try {
      const n = await fullSync(car.id);
      toast(`Synced · ${n} rows in sheet`);
    } catch (e: any) {
      toast(e.message, 'bad');
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(scriptCode);
    toast('Script copied to clipboard');
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      {linked && (
        <Card className="glow fade-in">
          <div className="spread wrap" style={{ flexWrap: 'wrap', gap: 16 }}>
            <div className="row" style={{ gap: 14 }}>
              <div className="car-avatar" style={{ background: 'color-mix(in srgb, var(--ok) 18%, transparent)', color: 'var(--ok)', width: 46, height: 46 }}>
                <CheckCircle2 size={22} />
              </div>
              <div>
                <div className="h2">Connected to Google Sheets</div>
                <div className="small muted" style={{ marginTop: 3 }}>
                  {car.sheet!.spreadsheetName ? `${car.sheet!.spreadsheetName} › ` : ''}<b>{car.sheet!.tab}</b> · last sync {relTime(car.sheet!.lastSync)}
                  {pending + pendingDel > 0 && <> · <span style={{ color: 'var(--warn)' }}>{pending + pendingDel} pending</span></>}
                </div>
              </div>
            </div>
            <div className="row">
              <button className="btn primary" onClick={syncNow} disabled={busy}>
                {busy ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} Sync now
              </button>
              <button className="btn ghost" onClick={() => { if (confirm('Unlink this sheet? Your local data and the sheet stay as they are.')) actions.saveCar({ ...car, sheet: undefined }); }}>
                <Unlink size={16} /> Unlink
              </button>
            </div>
          </div>
          {car.sheet!.lastError && <div style={{ marginTop: 14 }}><Callout tone="bad">{car.sheet!.lastError}</Callout></div>}
          {car.sheet!.token ? (
            <div style={{ marginTop: 14 }}><Callout tone="ok">Locked — the connector only accepts this CarGuy (secret token, never shown).</Callout></div>
          ) : (car.sheet!.version ?? 0) > 0 && (car.sheet!.version ?? 0) < 4 ? (
            <div style={{ marginTop: 14 }}>
              <Callout tone="warn">
                Anyone who learns your script URL could read or change this sheet. Paste the new connector (step 3 below) and use{' '}
                <span className="kbd">Manage deployments</span> › ✏️ › <b>New version</b> — CarGuy then locks it automatically.
              </Callout>
            </div>
          ) : null}
          {(car.sheet!.version ?? 0) > 0 && (car.sheet!.version ?? 0) < 3 && (
            <div style={{ marginTop: 14 }}>
              <Callout tone="warn">
                Your sheet runs connector v{car.sheet!.version}. Fill-ups sync fine; to also sync <b>expenses</b>, paste the new script (step 3 below)
                and use <span className="kbd">Deploy</span> › <span className="kbd">Manage deployments</span> › ✏️ › <b>New version</b>. The URL stays the same.
              </Callout>
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <Switch
              on={car.sheet!.autoSync}
              onChange={(v) => actions.saveCar({ ...car, sheet: { ...car.sheet!, autoSync: v } })}
              title="Auto-upload every fill-up"
              desc="Each saved, edited or deleted fill is written to the sheet immediately"
            />
          </div>
        </Card>
      )}

      <div className="grid g-2" style={{ alignItems: 'start' }}>
        <Card className="fade-in">
          <div className="card-head">
            <div>
              <div className="h2">{linked ? 'Change sheet' : 'Link a Google Sheet'}</div>
              <div className="small faint" style={{ marginTop: 4 }}>For {car.vendor} {car.model} {car.year} — each car can use its own sheet or tab</div>
            </div>
            <Link2 size={18} color="var(--accent-1)" />
          </div>
          <div className="stack">
            <Field label="Web app URL" hint="From step 5 of the guide — ends with /exec">
              <input className="input" value={url} onChange={(e) => { setUrl(e.target.value); setPing(null); }} placeholder="https://script.google.com/macros/s/…/exec" />
            </Field>
            <div className="grid g-2">
              <Field label="Tab name" hint="Created if missing; existing data is kept">
                <input className="input" list="tabs" value={tab} onChange={(e) => setTab(e.target.value)} />
                <datalist id="tabs">{ping?.tabs?.map((t) => <option key={t} value={t} />)}</datalist>
              </Field>
              <Field label="Token (optional)" hint="Leave empty — CarGuy pairs automatically (v4 connector)">
                <input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="••••••" autoComplete="off" />
              </Field>
            </div>
            <button className="btn" onClick={test} disabled={!url || testing}>
              {testing ? <Loader2 size={16} className="spin" /> : <ShieldCheck size={16} />} Test connection
            </button>
            {err && <Callout tone="bad">{err}</Callout>}
            {ping && (
              <>
                <Callout tone="ok">
                  Connected to <b>{ping.spreadsheet}</b>. Tabs: {ping.tabs?.join(', ')}.{' '}
                  {ping.tabs?.includes(tab) ? `“${tab}” exists — its rows will be read (columns are matched by header name).` : `“${tab}” will be created with formatted headers.`}
                </Callout>
                <div className="grid g-2">
                  <button className="btn grad" disabled={busy || !tab.trim()} onClick={() => link('merge')}>
                    <CloudUpload size={16} /> Link & merge
                  </button>
                  <button className="btn" disabled={busy || !tab.trim()} onClick={() => { if (confirm(`Replace this car's local log with the rows from “${tab}”?`)) link('load'); }}>
                    <CloudDownload size={16} /> Load from sheet
                  </button>
                </div>
                <div className="xs faint" style={{ lineHeight: 1.55 }}>
                  <b>Merge</b> uploads your local log and pulls anything already in the sheet. <b>Load</b> treats the sheet as the truth and replaces the local log.
                </div>
              </>
            )}
          </div>
        </Card>

        <Card className="fade-in">
          <div className="card-head">
            <div>
              <div className="h2">Setup guide</div>
              <div className="small faint" style={{ marginTop: 4 }}>~3 minutes · no Google Cloud project needed</div>
            </div>
          </div>
          <div className="steps">
            <div className="step">
              <h4>Open the spreadsheet</h4>
              <p>
                Use a new one (<a href="https://sheets.new" target="_blank" rel="noreferrer">sheets.new <ExternalLink size={11} /></a>) or any existing one — empty
                or already filled. Existing columns like <span className="kbd">Date</span> <span className="kbd">Price</span> <span className="kbd">Km</span>{' '}
                <span className="kbd">Liters</span> are recognized automatically.
              </p>
            </div>
            <div className="step">
              <h4>Open Apps Script</h4>
              <p>In the sheet menu choose <span className="kbd">Extensions</span> › <span className="kbd">Apps Script</span>. Delete the sample code.</p>
            </div>
            <div className="step">
              <h4>Paste the CarGuy connector</h4>
              <p style={{ marginBottom: 10 }}>Paste the script below and press <span className="kbd">Ctrl/⌘ S</span>.</p>
              <div className="code">{scriptCode.split('\n').slice(0, 40).join('\n')}{'\n…'}</div>
              <button className="btn sm" style={{ marginTop: 10 }} onClick={copy}><ClipboardCopy size={14} /> Copy full script</button>
            </div>
            <div className="step">
              <h4>Protection is automatic</h4>
              <p>
                When CarGuy first connects, the script creates a random secret and shares it only with this CarGuy — from then on
                nobody else can read or change your sheet, even with the URL. Leave the Token field empty.
              </p>
            </div>
            <div className="step">
              <h4>Deploy as a web app</h4>
              <p>
                <span className="kbd">Deploy</span> › <span className="kbd">New deployment</span> › gear icon › <span className="kbd">Web app</span>. Set{' '}
                <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then <span className="kbd">Deploy</span>.
              </p>
            </div>
            <div className="step">
              <h4>Authorize</h4>
              <p>
                Google asks you to authorize the script to edit <i>your</i> spreadsheet. Since it’s your own, unverified script, click{' '}
                <span className="kbd">Advanced</span> › <span className="kbd">Go to project</span> › <span className="kbd">Allow</span>.
              </p>
            </div>
            <div className="step">
              <h4>Paste the URL here</h4>
              <p>Copy the <b>Web app URL</b> (ends with <span className="kbd">/exec</span>), paste it on the left, and test the connection.</p>
            </div>
          </div>
          <Callout tone="info">
            <b>About permissions.</b> The spreadsheet itself stays private — you never share it. “Execute as Me” lets the script act on your
            sheet, and “Anyone” only means the app can call the script URL without a Google sign-in. Keep the URL private and set a token
            for extra safety. After editing the script later, use <span className="kbd">Manage deployments</span> › edit › <b>New version</b> so the URL stays the same.
          </Callout>
        </Card>
      </div>
    </div>
  );
}
