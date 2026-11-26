import { useState } from 'react';
import { CloudUpload, ExternalLink, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { Callout, Card, Field, Switch } from './ui';
import { actions, toast, useStore } from '../lib/store';
import { clientId, saveToCloud, signIn, signOut, useCloudStatus } from '../lib/cloud';
import { relTime } from '../lib/format';

export function GoogleButton({ label = 'Sign in with Google', onClick, busy }: { label?: string; onClick: () => void; busy?: boolean }) {
  return (
    <button className="btn google-btn" onClick={onClick} disabled={busy}>
      {busy ? (
        <Loader2 size={18} className="spin" />
      ) : (
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
      )}
      {label}
    </button>
  );
}

export async function doSignIn(setBusy?: (b: boolean) => void, switchAccount = false) {
  setBusy?.(true);
  try {
    await signIn(switchAccount);
  } catch (e: any) {
    toast(e.message, 'bad');
  } finally {
    setBusy?.(false);
  }
}

export function AccountCard() {
  const cloud = useStore((s) => s.cloud);
  const status = useCloudStatus();
  const [busy, setBusy] = useState(false);
  const [cid, setCid] = useState(cloud.clientId ?? '');
  const envId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const hasId = !!clientId();
  const origin = location.origin;

  return (
    <Card className="fade-in">
      <div className="h2" style={{ marginBottom: 6 }}>Google account</div>
      <div className="small muted" style={{ marginBottom: 18, lineHeight: 1.55 }}>
        Sign in to keep all your cars, fill-ups, expenses and settings in your own Google Drive and get them back on any device.
      </div>

      {cloud.user ? (
        <div className="stack">
          <div className="row" style={{ gap: 12 }}>
            {cloud.user.picture ? (
              <img src={cloud.user.picture} alt="" width={44} height={44} style={{ borderRadius: 14 }} referrerPolicy="no-referrer" />
            ) : (
              <div className="car-avatar" style={{ background: 'var(--accent-grad)', width: 44, height: 44 }}>{cloud.user.name[0]}</div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650 }}>{cloud.user.name}</div>
              <div className="small faint">{cloud.user.email}</div>
            </div>
            <span className={`badge ${status === 'disconnected' ? 'warn' : 'ok'}`} style={{ marginLeft: 'auto' }}>
              {status === 'disconnected' ? 'Session paused' : status === 'saving' ? 'Saving…' : 'Connected'}
            </span>
          </div>
          <div className="small muted">Last saved {relTime(cloud.lastSave)}{cloud.lastError ? ` · ${cloud.lastError}` : ''}</div>
          {status === 'disconnected' ? (
            <GoogleButton label="Reconnect" busy={busy} onClick={() => doSignIn(setBusy)} />
          ) : (
            <button className="btn" onClick={() => saveToCloud()} disabled={status === 'saving'}>
              <CloudUpload size={16} /> Save now
            </button>
          )}
          <Switch on={cloud.autoSave} onChange={(v) => actions.updateCloud({ autoSave: v })} title="Auto-save" desc="Save every change to your Google account" />
          <div className="row">
            <button className="btn ghost sm" onClick={() => doSignIn(setBusy, true)}><RefreshCw size={14} /> Switch account</button>
            <button className="btn ghost sm danger" onClick={signOut}><LogOut size={14} /> Sign out</button>
          </div>
        </div>
      ) : hasId ? (
        <GoogleButton busy={busy} onClick={() => doSignIn(setBusy)} />
      ) : (
        <Callout tone="info">Google sign-in needs a free OAuth Client ID (one-time, ~3 minutes). Follow the steps below.</Callout>
      )}

      {!envId && (
        <details className="guide" open={!hasId}>
          <summary>Set up Google sign-in</summary>
          <div className="steps" style={{ marginTop: 12 }}>
            <div className="step"><h4>Create a project</h4><p>Open <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud Console <ExternalLink size={11} /></a> and create a project named “CarGuy”.</p></div>
            <div className="step"><h4>Enable the Drive API</h4><p><a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">APIs & Services › Google Drive API <ExternalLink size={11} /></a> › <span className="kbd">Enable</span>.</p></div>
            <div className="step"><h4>Consent screen</h4><p><a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">Google Auth Platform <ExternalLink size={11} /></a> › Get started: app name “CarGuy”, your email, audience <b>External</b>. Under <span className="kbd">Audience</span> add your Gmail as a <b>test user</b>.</p></div>
            <div className="step"><h4>Create the client</h4><p><span className="kbd">Clients</span> › <span className="kbd">Create client</span> › type <b>Web application</b>. Under <b>Authorized JavaScript origins</b> add <span className="kbd">{origin}</span> (and your hosted URL later).</p></div>
            <div className="step"><h4>Paste the Client ID</h4><p>Copy the Client ID (ends with <span className="kbd">.apps.googleusercontent.com</span>) and paste it here.</p></div>
          </div>
          <Field label="OAuth Client ID">
            <div className="row" style={{ gap: 8 }}>
              <input className="input" value={cid} onChange={(e) => setCid(e.target.value.trim())} placeholder="1234-abc.apps.googleusercontent.com" />
              <button className="btn" disabled={!/\.apps\.googleusercontent\.com$/.test(cid)} onClick={() => { actions.updateCloud({ clientId: cid }); toast('Client ID saved'); }}>Save</button>
            </div>
          </Field>
          <div className="xs faint" style={{ marginTop: 8 }}>Developers: alternatively set <span className="kbd">VITE_GOOGLE_CLIENT_ID</span> in <span className="kbd">.env.local</span>. CarGuy only gets access to its own hidden app folder in your Drive — not your files.</div>
        </details>
      )}
    </Card>
  );
}
