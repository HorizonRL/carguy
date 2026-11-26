import { useRef } from 'react';
import { Download, Upload, Trash2 } from 'lucide-react';
import { Card, Field, Segmented, Switch } from '../components/ui';
import { actions, toast, useStore } from '../lib/store';
import { CURRENCIES } from '../lib/format';
import { AccountCard } from '../components/Account';

export function SettingsView() {
  const s = useStore((x) => x.settings);
  const file = useRef<HTMLInputElement>(null);

  const backup = () => {
    const blob = new Blob([actions.exportBackup()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carguy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid g-2" style={{ alignItems: 'start' }}>
      <div className="span-2"><AccountCard /></div>
      <Card className="fade-in">
        <div className="h2" style={{ marginBottom: 18 }}>Preferences</div>
        <div className="stack">
          <Field label="Currency">
            <select className="select input" value={s.currency} onChange={(e) => actions.updateSettings({ currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Consumption unit">
            <Segmented value={s.consumptionUnit} onChange={(v) => actions.updateSettings({ consumptionUnit: v })} options={[{ value: 'l100', label: 'L / 100 km' }, { value: 'kml', label: 'km / L' }]} />
          </Field>
          <Field label="Appearance">
            <Segmented value={s.theme} onChange={(v) => actions.updateSettings({ theme: v })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} />
          </Field>
          <Switch
            on={s.notifications}
            title="Browser notifications"
            desc="Get notified when a treatment is coming up"
            onChange={async (v) => {
              if (v && 'Notification' in window) {
                const p = await Notification.requestPermission();
                if (p !== 'granted') {
                  toast('Notifications are blocked in this browser', 'warn');
                  return;
                }
              }
              actions.updateSettings({ notifications: v });
            }}
          />
        </div>
      </Card>
      <Card className="fade-in">
        <div className="h2" style={{ marginBottom: 6 }}>Your data</div>
        <div className="small muted" style={{ marginBottom: 18, lineHeight: 1.55 }}>
          Everything is stored on this device and, when linked, in your own Google Sheets. Nothing goes anywhere else.
        </div>
        <div className="stack">
          <button className="btn" onClick={backup}><Download size={16} /> Download backup (JSON)</button>
          <button className="btn" onClick={() => file.current?.click()}><Upload size={16} /> Restore backup</button>
          <input
            ref={file}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                actions.importBackup(await f.text());
                toast('Backup restored');
              } catch (err: any) {
                toast(err.message, 'bad');
              }
              e.target.value = '';
            }}
          />
          <button
            className="btn ghost danger"
            onClick={() => {
              if (confirm('Erase all cars and fill-ups from this device? Linked Google Sheets are not touched.')) actions.resetAll();
            }}
          >
            <Trash2 size={16} /> Erase local data
          </button>
        </div>
      </Card>
    </div>
  );
}
