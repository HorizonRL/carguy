import { useState } from 'react';
import { ArrowRight, BarChart3, Fuel, Sheet, Wrench } from 'lucide-react';
import { Card, Field } from '../components/ui';
import { CarForm } from '../components/CarForm';
import { actions, useStore } from '../lib/store';
import { CURRENCIES } from '../lib/format';
import { GoogleButton, doSignIn } from '../components/Account';
import { clientId } from '../lib/cloud';

export function Onboarding() {
  const cars = useStore((s) => s.cars);
  const settings = useStore((s) => s.settings);
  const [currency, setCurrency] = useState(settings.currency || '');
  const [carOpen, setCarOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const features = [
    { icon: <Fuel size={18} />, t: 'Real consumption', d: 'Full-to-full math that understands partial fills and your tank size' },
    { icon: <BarChart3 size={18} />, t: 'Deep analytics', d: 'Km, spend, stops & consumption by month and year' },
    { icon: <Wrench size={18} />, t: 'Service reminders', d: 'Know before your next treatment is due' },
    { icon: <Sheet size={18} />, t: 'Your Google Sheet', d: 'Every fill-up lands in a sheet you own' },
  ];

  return (
    <div className="onboard">
      <div className="onboard-card fade-in">
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark"><Fuel size={17} color="#fff" /></div>
          <div>CarGuy<small>Fuel & Care</small></div>
        </div>
        <h1>
          Every liter,<br /> <span className="grad-text">accounted for.</span>
        </h1>
        <p className="muted" style={{ fontSize: 17, lineHeight: 1.55, margin: '0 0 28px', maxWidth: 520 }}>
          A precise fuel & maintenance tracker for your cars — with the analytics of a trading desk and the calm of a well-made watch.
        </p>
        <div className="grid g-2" style={{ marginBottom: 28 }}>
          {features.map((f) => (
            <div key={f.t} className="insight">
              <div className="ic">{f.icon}</div>
              <div>
                <div style={{ fontWeight: 650, fontSize: 14 }}>{f.t}</div>
                <div className="xs faint" style={{ marginTop: 3, lineHeight: 1.45 }}>{f.d}</div>
              </div>
            </div>
          ))}
        </div>
        <Card>
          <div className="grid g-2" style={{ alignItems: 'end' }}>
            <Field label="Your currency">
              <select className="select input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="" disabled>Choose…</option>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </Field>
            <button
              className="btn grad lg"
              disabled={!currency}
              onClick={() => {
                actions.updateSettings({ currency });
                if (cars.length) actions.updateSettings({ onboarded: true });
                else setCarOpen(true);
              }}
            >
              Register my car <ArrowRight size={18} />
            </button>
          </div>
        </Card>
        {clientId() && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 18, gap: 12 }}>
            <span className="small faint">Already using CarGuy?</span>
            <GoogleButton label="Restore with Google" busy={busy} onClick={() => doSignIn(setBusy)} />
          </div>
        )}
      </div>
      {carOpen && (
        <CarForm
          onClose={() => {
            setCarOpen(false);
            actions.updateSettings({ onboarded: true });
          }}
        />
      )}
    </div>
  );
}
