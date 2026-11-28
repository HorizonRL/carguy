import { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  MoreHorizontal,
  ChevronsUpDown,
  Cloud,
  CloudOff,
  Fuel,
  LayoutDashboard,
  List,
  Loader2,
  Plus,
  Settings as Cog,
  Warehouse,
  Wrench,
  Wallet,
} from 'lucide-react';
import { useStore, actions, useSyncing } from './lib/store';
import { useAnalysis } from './lib/hooks';
import { maintenanceStatus } from './lib/maintenance';
import { relTime } from './lib/format';
import { Modal, Toasts } from './components/ui';
import { FillForm } from './components/FillForm';
import { CarForm } from './components/CarForm';
import { Dashboard } from './views/Dashboard';
import { Log } from './views/Log';
import { Analytics } from './views/Analytics';
import { Maintenance } from './views/Maintenance';
import { Expenses } from './views/Expenses';
import { Garage } from './views/Garage';
import { CarAvatar } from './components/CarVisual';
import { Sync } from './views/Sync';
import { SettingsView } from './views/Settings';
import { Onboarding } from './views/Onboarding';
import type { FillUp } from './lib/types';
import { useCloudStatus } from './lib/cloud';

export type View = 'overview' | 'log' | 'analytics' | 'expenses' | 'maintenance' | 'garage' | 'sync' | 'settings';

const NAV: { id: View; label: string; icon: JSX.Element; mobile?: boolean }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={18} />, mobile: true },
  { id: 'log', label: 'Fuel log', icon: <List size={18} />, mobile: true },
  { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={18} />, mobile: true },
  { id: 'expenses', label: 'Expenses', icon: <Wallet size={18} /> },
  { id: 'maintenance', label: 'Maintenance', icon: <Wrench size={18} />, mobile: true },
  { id: 'garage', label: 'Garage', icon: <Warehouse size={18} /> },
  { id: 'sync', label: 'Google Sheets', icon: <Cloud size={18} /> },
  { id: 'settings', label: 'Settings', icon: <Cog size={18} /> },
];

const TITLES: Record<View, [string, string]> = {
  overview: ['Overview', ''],
  log: ['Fuel log', 'Every refuel, with the math behind it'],
  analytics: ['Analytics', 'Distance, spend, stops and consumption over time'],
  expenses: ['Expenses', 'Insurance, garage, test, rental and the true cost of ownership'],
  maintenance: ['Maintenance', 'Treatment counters and reminders'],
  garage: ['Garage', 'Your registered cars'],
  sync: ['Google Sheets', 'Store every fill-up in a sheet you own'],
  settings: ['Settings', ''],
};

function useTheme(theme: 'dark' | 'light' | 'system') {
  useEffect(() => {
    const apply = () => {
      const t = theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme;
      document.documentElement.dataset.theme = t;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f4f5f9' : '#06070b');
    };
    apply();
    const mq = matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

function readHash(): View {
  const h = location.hash.replace('#/', '') as View;
  return NAV.some((n) => n.id === h) ? h : 'overview';
}

/** auto-open the fill-up form once per page load (not again after closing it) */
let autoOpened = false;
const RESUME_AFTER_MS = 10 * 60 * 1000;

export default function App() {
  const cars = useStore((s) => s.cars);
  const settings = useStore((s) => s.settings);
  const { car, analysis } = useAnalysis();
  const [view, setView] = useState<View>(readHash);
  const [fillModal, setFillModal] = useState<FillUp | 'new' | null>(null);
  const [carMenu, setCarMenu] = useState(false);
  const [addCar, setAddCar] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const syncing = useSyncing(car?.id ?? null);
  const cloud = useStore((s) => s.cloud);
  const cloudStatus = useCloudStatus();
  useTheme(settings.theme);

  useEffect(() => {
    const h = () => setView(readHash());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  const go = (v: View) => {
    location.hash = `#/${v}`;
    setView(v);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Phone: the usual reason to open CarGuy is to log a fill-up, so start right in the form —
  // on launch, and when coming back to the app after a while in the background.
  // Only on the overview (deep links like #/garage are respected) and once a car is set up.
  const ready = !!car && !!settings.currency;
  useEffect(() => {
    if (!ready) return;
    const isPhone = () => matchMedia('(max-width: 860px) and (pointer: coarse)').matches; // touch phone, not a narrow desktop window
    const atHome = () => readHash() === 'overview';
    if (!autoOpened && isPhone() && atHome()) setFillModal((m) => m ?? 'new');
    autoOpened = true;
    let hiddenAt = 0;
    const vis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > RESUME_AFTER_MS && isPhone() && atHome()) setFillModal((m) => m ?? 'new');
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [ready]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (fillModal || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setFillModal('new');
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [fillModal]);

  if (!cars.length || !settings.currency) {
    return (
      <>
        <div className="ambient" />
        <Onboarding />
        <Toasts />
      </>
    );
  }
  if (!car || !analysis) return null;

  const alertCount = car.maintenance.filter((m) => maintenanceStatus(m, analysis, car).state !== 'ok').length;
  const [title, subtitle] = TITLES[view];
  const carName = car.nickname || `${car.vendor} ${car.model}`;

  const CarSwitcher = ({ compact }: { compact?: boolean }) => (
    <div style={{ position: 'relative' }}>
      <button className="car-pill" onClick={() => setCarMenu((v) => !v)} style={compact ? { padding: 8, width: 'auto' } : undefined}>
        <CarAvatar car={car} />
        {!compact && (
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="n">{carName}</div>
            <div className="s">{car.vendor} {car.model} · {car.year}</div>
          </div>
        )}
        <ChevronsUpDown size={16} color="var(--ink-3)" />
      </button>
      {carMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 39 }} onClick={() => setCarMenu(false)} />
          <div className="menu" style={{ top: 'calc(100% + 8px)', left: compact ? 'auto' : 0, right: compact ? 0 : 'auto' }}>
            {cars.map((c) => (
              <button key={c.id} onClick={() => { actions.setActiveCar(c.id); setCarMenu(false); }}>
                <CarAvatar car={c} size={30} />
                <div>
                  <div style={{ fontWeight: 600 }}>{c.nickname || `${c.vendor} ${c.model}`}</div>
                  <div className="xs faint">{c.year}</div>
                </div>
              </button>
            ))}
            <div style={{ height: 1, background: 'var(--hair)', margin: '6px 0' }} />
            <button onClick={() => { setCarMenu(false); setAddCar(true); }}>
              <Plus size={16} /> Add a car
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <div className="ambient" />
      <div className="app">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark"><Fuel size={17} color="#fff" /></div>
            <div>CarGuy<small>Fuel & Care</small></div>
          </div>
          <CarSwitcher />
          <nav className="nav">
            {NAV.map((n) => (
              <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
                {n.icon}
                {n.label}
                {n.id === 'maintenance' && alertCount > 0 && <span className="badge warn">{alertCount}</span>}
                {n.id === 'sync' && car.sheet?.url && <span className="badge ok">On</span>}
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <button className="account-chip" onClick={() => go('settings')}>
              {cloud.user?.picture ? <img src={cloud.user.picture} alt="" width={28} height={28} referrerPolicy="no-referrer" /> : <Cloud size={18} color="var(--ink-3)" />}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cloud.user ? cloud.user.name : 'Sign in with Google'}</div>
                <div className="xs faint">{cloud.user ? (cloudStatus === 'disconnected' ? 'Reconnect to sync' : cloudStatus === 'saving' ? 'Saving…' : 'Saved to Google') : 'Save your data in the cloud'}</div>
              </div>
              <span className="dot" style={{ background: cloud.user ? (cloudStatus === 'disconnected' ? 'var(--warn)' : 'var(--ok)') : 'var(--ink-3)' }} />
            </button>
            <button className="btn grad lg block" onClick={() => setFillModal('new')}>
              <Plus size={18} /> Log fill-up
            </button>
            <div className="xs faint row" style={{ justifyContent: 'center', gap: 6 }}>
              {car.sheet?.url ? (
                <>{syncing ? <Loader2 size={12} className="spin" /> : <Cloud size={12} />} Sheet synced {relTime(car.sheet.lastSync)}</>
              ) : (
                <><CloudOff size={12} /> Stored on this device</>
              )}
              <span className="kbd" style={{ fontSize: 10, padding: '0 5px' }}>N</span>
            </div>
          </div>
        </aside>

        <main className="main">
          <div className="topbar">
            <div>
              <div className="eyebrow">{view === 'overview' ? `${car.year} · ${car.vendor} ${car.model}` : title}</div>
              <h1 className="h1">{view === 'overview' ? carName : title}</h1>
              {subtitle && <div className="muted small" style={{ marginTop: 6 }}>{subtitle}</div>}
            </div>
            <div className="desktop-hide"><CarSwitcher compact /></div>
          </div>

          <div key={view + car.id}>
            {view === 'overview' && <Dashboard onAdd={() => setFillModal('new')} go={go} />}
            {view === 'log' && <Log onAdd={() => setFillModal('new')} onEdit={(f) => setFillModal(f)} />}
            {view === 'analytics' && <Analytics />}
            {view === 'expenses' && <Expenses />}
            {view === 'maintenance' && <Maintenance />}
            {view === 'garage' && <Garage />}
            {view === 'sync' && <Sync />}
            {view === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      <nav className="tabbar">
        {NAV.filter((n) => n.mobile).map((n) => (
          <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => go(n.id)}>
            {n.icon}
            {n.label.split(' ')[0]}
          </button>
        ))}
        <button className={NAV.some((n) => !n.mobile && n.id === view) ? 'active' : ''} onClick={() => setMoreOpen(true)}>
          <MoreHorizontal size={18} />
          More
        </button>
      </nav>
      {moreOpen && (
        <Modal title="More" onClose={() => setMoreOpen(false)}>
          <div className="more-list">
            {NAV.filter((n) => !n.mobile).map((n) => (
              <button
                key={n.id}
                className={`more-item ${view === n.id ? 'on' : ''}`}
                onClick={() => {
                  setMoreOpen(false);
                  go(n.id);
                }}
              >
                <span className="ic">{n.icon}</span>
                <span className="lbl">
                  {n.label}
                  <span className="xs faint">{TITLES[n.id][1]}</span>
                </span>
                <ChevronRight size={18} className="faint" />
              </button>
            ))}
          </div>
        </Modal>
      )}
      <button className="fab" onClick={() => setFillModal('new')} aria-label="Log fill-up">
        <Plus size={26} />
      </button>

      {fillModal && <FillForm car={car} fill={fillModal === 'new' ? undefined : fillModal} onClose={() => setFillModal(null)} />}
      {addCar && <CarForm onClose={() => setAddCar(false)} />}
      <Toasts />
    </>
  );
}
